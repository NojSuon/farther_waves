//! Tiny static file server: `cargo run -p dev_server --release [-- --lan] [--port 8080]`
//! Serves ./web. With --lan it binds 0.0.0.0 so phones/iPads on your Wi-Fi can play.

use std::fs;
use std::io::{BufRead, BufReader, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Component, Path, PathBuf};
use std::thread;

fn mime(p: &Path) -> &'static str {
    match p.extension().and_then(|e| e.to_str()).unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "wasm" => "application/wasm",
        "json" | "webmanifest" => "application/json",
        "png" => "image/png",
        "svg" => "image/svg+xml",
        "ico" => "image/x-icon",
        _ => "application/octet-stream",
    }
}

fn handle(mut s: TcpStream, root: PathBuf) {
    let mut line = String::new();
    {
        let mut r = BufReader::new(&s);
        if r.read_line(&mut line).is_err() {
            return;
        }
        // drain headers
        let mut h = String::new();
        while r.read_line(&mut h).map(|n| n > 2).unwrap_or(false) {
            h.clear();
        }
    }
    let path = line.split_whitespace().nth(1).unwrap_or("/");
    let path = path.split('?').next().unwrap_or("/");
    let rel = if path == "/" { "index.html" } else { path.trim_start_matches('/') };
    let rel = Path::new(rel);
    // refuse path traversal
    if rel.components().any(|c| !matches!(c, Component::Normal(_))) {
        let _ = s.write_all(b"HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\n\r\n");
        return;
    }
    let full = root.join(rel);
    match fs::read(&full) {
        Ok(body) => {
            let head = format!(
                "HTTP/1.1 200 OK\r\nContent-Type: {}\r\nContent-Length: {}\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n",
                mime(&full),
                body.len()
            );
            let _ = s.write_all(head.as_bytes());
            let _ = s.write_all(&body);
        }
        Err(_) => {
            let msg = b"404 - the pelicans could not find that file";
            let head = format!("HTTP/1.1 404 Not Found\r\nContent-Length: {}\r\nConnection: close\r\n\r\n", msg.len());
            let _ = s.write_all(head.as_bytes());
            let _ = s.write_all(msg);
        }
    }
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let lan = args.iter().any(|a| a == "--lan");
    let port = args
        .iter()
        .position(|a| a == "--port")
        .and_then(|i| args.get(i + 1))
        .and_then(|p| p.parse::<u16>().ok())
        .unwrap_or(8080);
    let root = std::env::current_dir().unwrap().join("web");
    let host = if lan { "0.0.0.0" } else { "127.0.0.1" };
    let listener = TcpListener::bind((host, port)).expect("could not bind port");
    println!("Farther Waves running at http://localhost:{port}  (serving {})", root.display());
    if lan {
        println!("LAN mode: open http://<this-pc-ip>:{port} on your phone/iPad");
    }
    for stream in listener.incoming().flatten() {
        let root = root.clone();
        thread::spawn(move || handle(stream, root));
    }
}
