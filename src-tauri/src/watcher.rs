//! Watches the open project folder and tells the frontend when files change,
//! so edits made while practising show up without a manual reload.
//!
//! One watcher at a time, owned by `ProjectWatcher`. `load_project` (re)starts
//! it for the project root; `close_project` drops it. Events are debounced on
//! this side and filtered with the same rules as the file walker, so noise
//! from `.git/`, build output and editor dotfiles never reaches the webview.

use std::path::{Component, Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;

use notify_debouncer_mini::notify::{RecommendedWatcher, RecursiveMode};
use notify_debouncer_mini::{new_debouncer, DebounceEventResult, DebouncedEventBatch, Debouncer};
use tauri::{AppHandle, Emitter};

use crate::commands::{IGNORED_DIR_NAMES, PREZL_ASSETS_DIR};

/// Event the frontend listens for. Payload: project-relative paths that
/// changed (forward slashes), or an empty list when the OS dropped events
/// and everything should be treated as changed.
pub const PROJECT_CHANGED_EVENT: &str = "prezl://project-changed";

/// Long enough to fold an editor's save (write temp, rename, touch) into one
/// batch; short enough that the reload feels immediate.
const DEBOUNCE: Duration = Duration::from_millis(250);

struct Active {
    root: PathBuf,
    _debouncer: Debouncer<RecommendedWatcher>,
}

#[derive(Default)]
pub struct ProjectWatcher(Mutex<Option<Active>>);

impl ProjectWatcher {
    /// Watch `root`, replacing any previous watcher. A no-op when `root` is
    /// already being watched, so a reload (which calls `load_project` again)
    /// doesn't drop events by tearing the watcher down and back up.
    pub fn watch(&self, app: &AppHandle, root: &Path) {
        let mut guard = self.0.lock().unwrap();
        if guard.as_ref().is_some_and(|a| a.root == root) {
            return;
        }
        *guard = None;

        let app = app.clone();
        // A failed watcher (e.g. inotify limit on Linux) just means no live
        // reload; Cmd/Ctrl+R still works, so don't fail the project load.
        let Some(debouncer) = start(root, move |changed| {
            let _ = app.emit(PROJECT_CHANGED_EVENT, changed);
        }) else {
            return;
        };
        *guard = Some(Active {
            root: root.to_path_buf(),
            _debouncer: debouncer,
        });
    }

    pub fn stop(&self) {
        *self.0.lock().unwrap() = None;
    }
}

/// Start a debounced recursive watcher on `root`, calling `on_change` with
/// the relevant relative paths of each batch (empty = rescan everything).
/// Returns None if the OS watcher can't be created.
fn start(
    root: &Path,
    on_change: impl Fn(Vec<String>) + Send + 'static,
) -> Option<Debouncer<RecommendedWatcher>> {
    let base = root.to_path_buf();
    let handler = move |res: DebounceEventResult| {
        let changed: Vec<String> = match res {
            Ok(DebouncedEventBatch::Events(events)) => {
                let mut paths: Vec<String> = events
                    .iter()
                    .filter_map(|e| relevant_relative(&base, &e.path))
                    .collect();
                paths.sort();
                paths.dedup();
                if paths.is_empty() {
                    return;
                }
                paths
            }
            // Missed events: ask for a full reload.
            Ok(DebouncedEventBatch::Rescan) => Vec::new(),
            Ok(_) | Err(_) => return,
        };
        on_change(changed);
    };
    let mut debouncer = new_debouncer(DEBOUNCE, handler).ok()?;
    debouncer
        .watcher()
        .watch(root, RecursiveMode::Recursive)
        .ok()?;
    Some(debouncer)
}

/// The project-relative path for `path`, or None when the walker would skip
/// it: anything under an ignored folder or a dotfolder other than `.prezl/`,
/// and dotfiles (editor swap files, `.DS_Store`). The manifest is kept: a
/// `prezl.yaml` edit is the change that most needs a reload.
fn relevant_relative(base: &Path, path: &Path) -> Option<String> {
    let rel = path.strip_prefix(base).ok()?;
    let mut parts: Vec<String> = Vec::new();
    for comp in rel.components() {
        let Component::Normal(part) = comp else {
            return None;
        };
        let name = part.to_string_lossy();
        if name.starts_with('.') && name != PREZL_ASSETS_DIR {
            return None;
        }
        if IGNORED_DIR_NAMES.contains(&name.as_ref()) {
            return None;
        }
        parts.push(name.into_owned());
    }
    if parts.is_empty() {
        return None;
    }
    Some(parts.join("/"))
}

#[cfg(test)]
mod tests {
    use super::{relevant_relative, start};
    use std::path::Path;
    use std::sync::mpsc;
    use std::time::Duration;

    /// End to end against the real OS watcher: a source edit is reported,
    /// a .git change is not.
    #[test]
    fn reports_real_file_changes_and_ignores_noise() {
        let dir = std::env::temp_dir().join(format!("prezl-watch-{}", std::process::id()));
        std::fs::create_dir_all(dir.join("src")).unwrap();
        std::fs::create_dir_all(dir.join(".git")).unwrap();
        let root = std::fs::canonicalize(&dir).unwrap();

        let (tx, rx) = mpsc::channel();
        let _watcher = start(&root, move |paths| {
            let _ = tx.send(paths);
        })
        .expect("watcher starts");
        // Let the OS watcher settle before writing.
        std::thread::sleep(Duration::from_millis(300));

        std::fs::write(root.join(".git").join("index"), "noise").unwrap();
        std::fs::write(root.join("src").join("App.cs"), "class App {}").unwrap();

        let mut seen: Vec<String> = Vec::new();
        let deadline = std::time::Instant::now() + Duration::from_secs(5);
        while std::time::Instant::now() < deadline && !seen.contains(&"src/App.cs".to_string()) {
            if let Ok(batch) = rx.recv_timeout(Duration::from_millis(200)) {
                seen.extend(batch);
            }
        }
        let _ = std::fs::remove_dir_all(&dir);
        assert!(seen.contains(&"src/App.cs".to_string()), "saw {seen:?}");
        assert!(!seen.iter().any(|p| p.starts_with(".git")), "saw {seen:?}");
    }

    fn rel(p: &str) -> Option<String> {
        relevant_relative(Path::new("/talk"), Path::new(p))
    }

    #[test]
    fn keeps_source_files_manifest_and_prezl_folder() {
        assert_eq!(rel("/talk/src/App.cs").as_deref(), Some("src/App.cs"));
        assert_eq!(rel("/talk/prezl.yaml").as_deref(), Some("prezl.yaml"));
        assert_eq!(
            rel("/talk/.prezl/README.md").as_deref(),
            Some(".prezl/README.md")
        );
    }

    #[test]
    fn skips_noise() {
        assert_eq!(rel("/talk/.git/index"), None);
        assert_eq!(rel("/talk/src/.App.cs.swp"), None);
        assert_eq!(rel("/talk/.DS_Store"), None);
        assert_eq!(rel("/talk/node_modules/x/index.js"), None);
        assert_eq!(rel("/talk/src/obj/Debug/x.cs"), None);
        assert_eq!(rel("/talk"), None);
        assert_eq!(rel("/elsewhere/file.cs"), None);
    }
}
