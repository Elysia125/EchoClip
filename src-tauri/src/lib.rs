use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Manager, WindowEvent,
};

use std::fs;
use std::path::Path;

/// 模拟 Ctrl+V 粘贴按键
#[tauri::command]
fn simulate_paste() {
    #[cfg(target_os = "windows")]
    {
        use windows::Win32::UI::Input::KeyboardAndMouse::{
            SendInput, INPUT, INPUT_TYPE, KEYBD_EVENT_FLAGS,
            VK_CONTROL, VK_V, KEYEVENTF_KEYUP,
        };

        unsafe {
            let mut inputs: [INPUT; 4] = std::mem::zeroed();

            // Ctrl down
            inputs[0].r#type = INPUT_TYPE(1);
            inputs[0].Anonymous.ki.wVk = VK_CONTROL;
            inputs[0].Anonymous.ki.dwFlags = KEYBD_EVENT_FLAGS(0);

            // V down
            inputs[1].r#type = INPUT_TYPE(1);
            inputs[1].Anonymous.ki.wVk = VK_V;
            inputs[1].Anonymous.ki.dwFlags = KEYBD_EVENT_FLAGS(0);

            // V up
            inputs[2].r#type = INPUT_TYPE(1);
            inputs[2].Anonymous.ki.wVk = VK_V;
            inputs[2].Anonymous.ki.dwFlags = KEYEVENTF_KEYUP;

            // Ctrl up
            inputs[3].r#type = INPUT_TYPE(1);
            inputs[3].Anonymous.ki.wVk = VK_CONTROL;
            inputs[3].Anonymous.ki.dwFlags = KEYEVENTF_KEYUP;

            SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
        }
    }
}

/// 读取本地图片并返回 base64 data URL（绕过 asset scope 问题）
#[tauri::command]
fn load_image_as_base64(path: String) -> Result<String, String> {
    let p = Path::new(&path);
    if !p.exists() {
        return Err(format!("文件不存在: {}", path));
    }

    let ext = p.extension()
        .and_then(|e| e.to_str())
        .unwrap_or("png")
        .to_lowercase();

    let mime = match ext.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "gif" => "image/gif",
        "bmp" => "image/bmp",
        "svg" => "image/svg+xml",
        _ => "image/png",
    };

    let data = fs::read(&path).map_err(|e| format!("读取文件失败: {}", e))?;
    let b64 = base64::Engine::encode(&base64::engine::general_purpose::STANDARD, &data);
    Ok(format!("data:{};base64,{}", mime, b64))
}

/// 复制文件（用于将选中图片复制到 appData 目录）
#[tauri::command]
fn copy_file(src: String, dest: String) -> Result<(), String> {
    // 确保目标目录存在
    if let Some(parent) = Path::new(&dest).parent() {
        fs::create_dir_all(parent).map_err(|e| format!("创建目录失败: {}", e))?;
    }
    fs::copy(&src, &dest).map_err(|e| format!("复制文件失败: {}", e))?;
    Ok(())
}

/// 将 RGBA 原始像素数据编码为 PNG 并保存到指定路径
#[tauri::command]
async fn save_rgba_as_png(path: String, rgba: Vec<u8>, width: u32, height: u32) -> Result<(), String> {
    // 确保目标目录存在
    if let Some(parent) = Path::new(&path).parent() {
        fs::create_dir_all(parent).map_err(|e| format!("创建目录失败: {}", e))?;
    }

    // 从 RGBA 数据创建 ImageBuffer
    let img = image::RgbaImage::from_raw(width, height, rgba)
        .ok_or("RGBA 数据长度与指定的宽高不匹配")?;

    // 编码为 PNG 并保存
    img.save_with_format(&path, image::ImageFormat::Png)
        .map_err(|e| format!("保存 PNG 失败: {}", e))?;

    Ok(())
}

/// 读取文件字节（用于将图片写回剪贴板）
#[tauri::command]
fn read_file_bytes(path: String) -> Result<Vec<u8>, String> {
    fs::read(&path).map_err(|e| format!("读取文件失败: {}", e))
}

/// 从系统剪贴板读取图片，编码为 PNG 保存到指定目录，返回 (文件名, MD5哈希)
/// 如果剪贴板没有图片，返回 None
#[tauri::command]
fn read_clipboard_image(images_dir: String) -> Result<Option<(String, String)>, String> {
    use arboard::Clipboard;

    let mut clipboard = Clipboard::new()
        .map_err(|e| format!("打开剪贴板失败: {}", e))?;

    let image_data = match clipboard.get_image() {
        Ok(img) => img,
        Err(_) => return Ok(None), // 剪贴板没有图片
    };

    let width = image_data.width as u32;
    let height = image_data.height as u32;

    // 确保目录存在
    fs::create_dir_all(&images_dir)
        .map_err(|e| format!("创建目录失败: {}", e))?;

    // 从 RGBA 数据创建 ImageBuffer
    let img = image::RgbaImage::from_raw(width, height, image_data.bytes.to_vec())
        .ok_or("创建图片缓冲区失败")?;

    // 先编码为 PNG 字节，用于计算 hash
    let mut png_bytes: Vec<u8> = Vec::new();
    img.write_to(&mut std::io::Cursor::new(&mut png_bytes), image::ImageFormat::Png)
        .map_err(|e| format!("编码 PNG 失败: {}", e))?;

    // 计算 MD5
    let hash = format!("{:x}", md5::compute(&png_bytes));

    let file_name = format!("{}.png", hash);
    let file_path = Path::new(&images_dir).join(&file_name);

    // 如果文件已存在，直接返回（去重）
    if file_path.exists() {
        return Ok(Some((file_name, hash)));
    }

    // 保存 PNG 文件
    fs::write(&file_path, &png_bytes)
        .map_err(|e| format!("保存 PNG 失败: {}", e))?;

    Ok(Some((file_name, hash)))
}

/// 检查系统剪贴板是否包含图片
#[tauri::command]
fn clipboard_has_image() -> bool {
    use arboard::Clipboard;
    let mut clipboard = match Clipboard::new() {
        Ok(c) => c,
        Err(_) => return false,
    };
    clipboard.get_image().is_ok()
}

/// Windows OCR 识别图片中的文字
#[tauri::command]
async fn ocr_image(path: String) -> Result<String, String> {
    #[cfg(target_os = "windows")]
    {
        let escaped_path = path.replace("'", "''");
        let ps_script = format!(
            r#"
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asyncInfo = [Windows.Storage.StorageFile]::GetFileFromPathAsync('{}')
$task = $asyncInfo.GetAwaiter()
while (-not $task.IsCompleted) {{ Start-Sleep -Milliseconds 50 }}
$file = $task.GetResult()
$ocrEngine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
$stream = $file.OpenAsync([Windows.Storage.FileAccessMode]::Read).GetAwaiter().GetResult()
$decoder = [Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream).GetAwaiter().GetResult()
$bmp = $decoder.GetSoftwareBitmapAsync().GetAwaiter().GetResult()
$result = $ocrEngine.RecognizeAsync($bmp).GetAwaiter().GetResult()
$result.Text
"#,
            escaped_path
        );

        // 使用 spawn_blocking 将同步阻塞的进程调用移到专用线程，避免阻塞 tokio 运行时
        let result = tokio::task::spawn_blocking(move || {
            std::process::Command::new("powershell")
                .args(["-NoProfile", "-NonInteractive", "-Command", &ps_script])
                .output()
                .map_err(|e| format!("执行 OCR 失败: {}", e))
        })
        .await
        .map_err(|e| format!("OCR 任务执行异常: {}", e))??;

        if result.status.success() {
            let text = String::from_utf8_lossy(&result.stdout).trim().to_string();
            if text.is_empty() {
                return Err("未识别到文字内容".to_string());
            }
            Ok(text)
        } else {
            let err = String::from_utf8_lossy(&result.stderr);
            Err(format!("OCR 识别失败: {}", err))
        }
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = path;
        Err("OCR 仅支持 Windows 平台".to_string())
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_sql::Builder::new().build())
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec!["--autostarted"]),
        ))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![
            simulate_paste,
            load_image_as_base64,
            copy_file,
            save_rgba_as_png,
            read_file_bytes,
            read_clipboard_image,
            clipboard_has_image,
            ocr_image
        ])
        .setup(|app| {
            // 构建托盘菜单
            let show_item = MenuItem::with_id(app, "show", "显示主窗口", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_item, &quit_item])?;

            // 构建系统托盘（唯一托盘，不由配置文件创建）
            TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("Clipboard Manager")
                .menu(&menu)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.set_focus();
                        }
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| match event {
                    TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } => {
                        let window = tray.app_handle().get_webview_window("main").unwrap();
                        if window.is_visible().unwrap() {
                            let _ = window.hide();
                        } else {
                            let _ = window.show();
                            let _ = window.set_focus();
                        }
                    }
                    _ => {}
                })
                .build(app)?;

            // 首次启动显示窗口（非自启动时）
            let args: Vec<String> = std::env::args().collect();
            if !args.contains(&"--autostarted".to_string()) {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.show();
                }
            }

            Ok(())
        })
        .on_window_event(|window, event| {
            // 拦截关闭事件，改为隐藏到托盘
            if let WindowEvent::CloseRequested { api, .. } = event {
                let _ = window.hide();
                api.prevent_close();

                // Windows 下释放内存
                #[cfg(target_os = "windows")]
                {
                    use windows::Win32::System::ProcessStatus::EmptyWorkingSet;
                    use windows::Win32::System::Threading::GetCurrentProcess;
                    unsafe {
                        let _ = EmptyWorkingSet(GetCurrentProcess());
                    }
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
