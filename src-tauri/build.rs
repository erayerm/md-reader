fn main() {
    // The version in the exe comes from there.
    println!("cargo:rerun-if-changed=../package.json");
    tauri_build::build()
}
