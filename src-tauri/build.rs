fn main() {
    // Load build-time-only config from .env (gitignored; never shipped to
    // end users) and bake it into the binary's compile-time environment via
    // `cargo:rustc-env`, so `option_env!("SN_XOR_KEY")` sees it in lib.rs.
    if let Ok(contents) = std::fs::read_to_string(".env") {
        for line in contents.lines() {
            let line = line.trim();
            if line.is_empty() || line.starts_with('#') {
                continue;
            }
            if let Some((key, value)) = line.split_once('=') {
                println!("cargo:rustc-env={}={}", key.trim(), value.trim());
            }
        }
    }
    println!("cargo:rerun-if-changed=.env");

    tauri_build::build()
}
