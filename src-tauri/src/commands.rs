use crate::db::{Database, JobRecord, NotebookRecord, TranscriptRecord};
use crate::keychain::KeychainVault;
use crate::llm::{LLMConfig, LLMService};
use crate::youtube::{ExtractedTranscript, PlaylistMetadata, YouTubeService};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, State};

#[derive(Serialize)]
pub struct ValidateUrlResult {
    pub valid: bool,
    pub video_id: Option<String>,
    pub playlist_id: Option<String>,
}

#[tauri::command]
pub fn validate_url(url: String) -> ValidateUrlResult {
    let video_id = YouTubeService::extract_video_id(&url);
    let playlist_id = YouTubeService::extract_playlist_id(&url);
    let valid = YouTubeService::is_valid_url(&url);

    ValidateUrlResult {
        valid,
        video_id,
        playlist_id,
    }
}

#[tauri::command]
pub async fn fetch_transcript(video_id: String) -> Result<ExtractedTranscript, String> {
    YouTubeService::fetch_transcript(&video_id).await
}

#[tauri::command]
pub async fn fetch_playlist(playlist_id: String) -> Result<PlaylistMetadata, String> {
    YouTubeService::fetch_playlist(&playlist_id).await
}

#[tauri::command]
pub fn save_api_key(provider: String, key: String) -> Result<(), String> {
    KeychainVault::set_key(&provider, &key)
}

#[tauri::command]
pub fn get_api_key(provider: String) -> Result<Option<String>, String> {
    KeychainVault::get_key(&provider)
}

#[tauri::command]
pub fn delete_api_key(provider: String) -> Result<(), String> {
    KeychainVault::delete_key(&provider)
}

#[tauri::command]
pub fn list_jobs(db: State<Arc<Database>>) -> Result<Vec<JobRecord>, String> {
    db.list_jobs().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_job(id: String, db: State<Arc<Database>>) -> Result<Option<JobRecord>, String> {
    db.get_job(&id).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn save_job(job: JobRecord, db: State<Arc<Database>>) -> Result<(), String> {
    db.insert_job(&job).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn list_notebooks(db: State<Arc<Database>>) -> Result<Vec<NotebookRecord>, String> {
    db.list_notebooks().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_notebook(id: String, db: State<Arc<Database>>) -> Result<Option<NotebookRecord>, String> {
    db.get_notebook(&id).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn save_notebook(notebook: NotebookRecord, db: State<Arc<Database>>) -> Result<(), String> {
    db.save_notebook(&notebook).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_notebook(id: String, db: State<Arc<Database>>) -> Result<(), String> {
    db.delete_notebook(&id).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_job(id: String, db: State<Arc<Database>>) -> Result<(), String> {
    db.delete_job(&id).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn save_transcript(transcript: TranscriptRecord, db: State<Arc<Database>>) -> Result<(), String> {
    db.insert_transcript(&transcript).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_transcript(video_id: String, db: State<Arc<Database>>) -> Result<Option<TranscriptRecord>, String> {
    db.get_transcript(&video_id).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn clear_all_data(db: State<Arc<Database>>) -> Result<(), String> {
    db.clear_all_data().map_err(|e| e.to_string())
}

#[derive(Debug, Deserialize)]
pub struct GeneratePromptRequest {
    pub prompt: String,
    pub system_prompt: Option<String>,
    pub provider: String,
    pub model: String,
    pub base_url: Option<String>,
    pub api_key: Option<String>,
}

#[tauri::command]
pub async fn stream_llm(
    app: AppHandle,
    request: GeneratePromptRequest,
    event_channel: String,
) -> Result<String, String> {
    // Attempt to use API key from request, fallback to OS keychain
    let api_key = request.api_key.filter(|k| !k.is_empty())
        .or_else(|| KeychainVault::get_key(&request.provider).ok().flatten());

    let config = LLMConfig {
        provider: request.provider,
        model: request.model,
        api_key,
        base_url: request.base_url,
    };

    let llm = LLMService::new();
    let channel = event_channel.clone();

    llm.stream_generate(
        &config,
        &request.prompt,
        request.system_prompt.as_deref(),
        move |token| {
            app.emit(&channel, token).ok();
        },
    )
    .await
}

#[tauri::command]
pub fn export_notebook_folder(
    base_path: String,
    folder_name: String,
    files: HashMap<String, String>,
) -> Result<String, String> {
    let sanitized_folder = folder_name
        .chars()
        .map(|c| if c.is_alphanumeric() || c == '-' || c == '_' || c == ' ' { c } else { '_' })
        .collect::<String>()
        .trim()
        .to_string();

    let root = std::path::PathBuf::from(&base_path).join(&sanitized_folder);
    std::fs::create_dir_all(&root).map_err(|e| format!("Failed to create folder: {}", e))?;

    for (rel_path, content) in files {
        let file_path = root.join(&rel_path);
        if let Some(parent) = file_path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| format!("Failed to create parent directory for {}: {}", rel_path, e))?;
        }
        std::fs::write(&file_path, content.as_bytes())
            .map_err(|e| format!("Failed to write file {}: {}", rel_path, e))?;
    }

    Ok(root.to_string_lossy().to_string())
}

#[tauri::command]
pub fn reveal_folder(path: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg(&path)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&path)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(&path)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}


