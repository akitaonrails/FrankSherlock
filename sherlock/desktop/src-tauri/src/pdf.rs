use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use pdfium_render::prelude::*;

use crate::error::{AppError, AppResult};

static PDFIUM: Mutex<Option<(PathBuf, Arc<Pdfium>)>> = Mutex::new(None);

/// Load PDFium from the bundled library path.
fn load_pdfium(lib_dir: &Path) -> AppResult<Arc<Pdfium>> {
    let path = Pdfium::pdfium_platform_library_name_at_path(lib_dir);
    let mut loaded = PDFIUM
        .lock()
        .map_err(|_| AppError::Config("PDFium library lock failed".into()))?;
    if let Some((loaded_path, pdfium)) = loaded.as_ref() {
        if loaded_path != &path {
            return Err(AppError::Config(format!(
                "PDFium is already loaded from {} instead of {}",
                loaded_path.display(),
                path.display()
            )));
        }
        return Ok(Arc::clone(pdfium));
    }

    // pdfium-render stores one set of bindings for the lifetime of the process.
    let bindings = Pdfium::bind_to_library(&path)
        .map_err(|e| AppError::Config(format!("Failed to load PDFium library: {e}")))?;
    let pdfium = Arc::new(Pdfium::new(bindings));
    *loaded = Some((path, Arc::clone(&pdfium)));
    Ok(pdfium)
}

/// Extract all text from a PDF, concatenating pages with "\n---\n" separators.
/// Returns (full_text, page_count).
pub fn extract_text(
    pdf_path: &Path,
    pdfium_lib: &Path,
    password: Option<&str>,
) -> AppResult<(String, u32)> {
    let pdfium = load_pdfium(pdfium_lib)?;
    let doc = pdfium
        .load_pdf_from_file(pdf_path, password)
        .map_err(|e| AppError::Config(format!("Failed to open PDF {}: {e}", pdf_path.display())))?;

    let page_count = doc.pages().len() as u32;
    let mut texts = Vec::with_capacity(page_count as usize);

    for page in doc.pages().iter() {
        let text = page.text().map_or_else(|_| String::new(), |t| t.all());
        texts.push(text);
    }

    let full_text = texts.join("\n---\n");
    Ok((full_text, page_count))
}

/// Check if a PDF is "scanned" (image-only) by checking if avg text per page < 50 chars.
pub fn is_scanned_pdf(full_text: &str, page_count: u32) -> bool {
    if page_count == 0 {
        return true;
    }
    let text_len = full_text.replace("\n---\n", "").trim().len();
    let avg_chars_per_page = text_len as f64 / page_count as f64;
    avg_chars_per_page < 50.0
}

/// Render a single page to an in-memory RGBA image buffer at a given DPI.
pub fn render_page(
    pdf_path: &Path,
    page_index: u32,
    dpi: u16,
    pdfium_lib: &Path,
    password: Option<&str>,
) -> AppResult<image::DynamicImage> {
    let pdfium = load_pdfium(pdfium_lib)?;
    let doc = pdfium
        .load_pdf_from_file(pdf_path, password)
        .map_err(|e| AppError::Config(format!("Failed to open PDF: {e}")))?;

    let pdfium_page_index = PdfPageIndex::try_from(page_index)
        .map_err(|e| AppError::Config(format!("Invalid PDF page index {page_index}: {e}")))?;
    let page = doc
        .pages()
        .get(pdfium_page_index)
        .map_err(|e| AppError::Config(format!("Failed to get page {page_index}: {e}")))?;

    let render_config = PdfRenderConfig::new()
        .set_target_width((page.width().value as f64 * dpi as f64 / 72.0).round() as Pixels);

    let bitmap = page
        .render_with_config(&render_config)
        .map_err(|e| AppError::Config(format!("Failed to render page: {e}")))?;

    bitmap
        .as_image()
        .map_err(|e| AppError::Config(format!("Failed to convert PDF page {page_index}: {e}")))
}

/// Find first N non-blank page indices. A page is "blank" if rendering at low DPI
/// produces mean brightness > 250. Returns indices of first `count` content pages.
pub fn find_content_pages(
    pdf_path: &Path,
    count: usize,
    pdfium_lib: &Path,
    password: Option<&str>,
) -> AppResult<Vec<u32>> {
    let pdfium = load_pdfium(pdfium_lib)?;
    let doc = pdfium
        .load_pdf_from_file(pdf_path, password)
        .map_err(|e| AppError::Config(format!("Failed to open PDF: {e}")))?;

    let page_count = doc.pages().len();
    let mut result = Vec::with_capacity(count);

    for idx in 0..page_count {
        if result.len() >= count {
            break;
        }

        let page = match doc.pages().get(idx) {
            Ok(p) => p,
            Err(_) => continue,
        };

        // Render at low resolution for quick blank detection
        let render_config = PdfRenderConfig::new().set_target_width(100);
        let img = match page
            .render_with_config(&render_config)
            .and_then(|bitmap| bitmap.as_image())
        {
            Ok(img) => img,
            Err(_) => {
                // If rendering fails, assume non-blank
                result.push(idx as u32);
                continue;
            }
        };

        let rgba = img.to_rgba8();
        let pixels = rgba.as_raw();
        if pixels.is_empty() {
            continue;
        }

        // Calculate mean brightness from RGBA pixels (use R, G, B, skip A)
        let mut total: u64 = 0;
        let mut count_pixels: u64 = 0;
        for chunk in pixels.chunks(4) {
            if chunk.len() >= 3 {
                total += (chunk[0] as u64 + chunk[1] as u64 + chunk[2] as u64) / 3;
                count_pixels += 1;
            }
        }
        let mean_brightness = total.checked_div(count_pixels).unwrap_or(255);

        if mean_brightness <= 250 {
            result.push(idx as u32);
        }
    }

    // If all pages were blank, just return first page(s)
    if result.is_empty() && page_count > 0 {
        for i in 0..count.min(page_count as usize) {
            result.push(i as u32);
        }
    }

    Ok(result)
}

/// Check if a PDF is password-protected without fully loading it.
pub fn is_password_protected(pdf_path: &Path, pdfium_lib: &Path) -> bool {
    let pdfium = match load_pdfium(pdfium_lib) {
        Ok(p) => p,
        Err(_) => return false,
    };
    let result = pdfium.load_pdf_from_file(pdf_path, None);
    matches!(
        result,
        Err(PdfiumError::PdfiumLibraryInternalError(
            PdfiumInternalError::PasswordError,
        ))
    )
}

/// Get the page count of a PDF without extracting text.
#[allow(dead_code)]
pub fn page_count(pdf_path: &Path, pdfium_lib: &Path, password: Option<&str>) -> AppResult<u32> {
    let pdfium = load_pdfium(pdfium_lib)?;
    let doc = pdfium
        .load_pdf_from_file(pdf_path, password)
        .map_err(|e| AppError::Config(format!("Failed to open PDF: {e}")))?;
    Ok(doc.pages().len() as u32)
}

/// Try each password against a PDF. Returns the first that works, or None.
pub fn try_passwords(pdf_path: &Path, pdfium_lib: &Path, passwords: &[String]) -> Option<String> {
    let pdfium = load_pdfium(pdfium_lib).ok()?;
    for pw in passwords {
        if pdfium.load_pdf_from_file(pdf_path, Some(pw)).is_ok() {
            return Some(pw.clone());
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bundled_pdfium_renders_a_page() {
        let lib_dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("lib");
        if !lib_dir.join(crate::platform::pdfium_lib_name()).exists() {
            assert!(
                std::env::var_os("CI").is_none(),
                "PDFium is missing from lib/"
            );
            return;
        }

        let temp_dir = tempfile::tempdir().unwrap();
        let pdf_path = temp_dir.path().join("blank.pdf");
        {
            let pdfium = load_pdfium(&lib_dir).unwrap();
            let mut doc = pdfium.create_new_pdf().unwrap();
            doc.pages_mut()
                .create_page_at_end(PdfPagePaperSize::a4())
                .unwrap();
            doc.save_to_file(&pdf_path).unwrap();
        }

        assert_eq!(page_count(&pdf_path, &lib_dir, None).unwrap(), 1);
        let image = render_page(&pdf_path, 0, 72, &lib_dir, None).unwrap();
        assert!((595..=596).contains(&image.width()));
        assert!((841..=843).contains(&image.height()));
        assert_eq!(
            find_content_pages(&pdf_path, 1, &lib_dir, None).unwrap(),
            vec![0]
        );
        assert!(render_page(&pdf_path, u32::MAX, 72, &lib_dir, None).is_err());
    }

    #[test]
    fn is_scanned_pdf_detects_empty() {
        assert!(is_scanned_pdf("", 5));
    }

    #[test]
    fn is_scanned_pdf_detects_sparse_text() {
        // 5 pages, only 100 chars total = 20 avg per page < 50
        let text = "a".repeat(100);
        assert!(is_scanned_pdf(&text, 5));
    }

    #[test]
    fn is_scanned_pdf_accepts_rich_text() {
        // 2 pages, 500 chars = 250 avg per page > 50
        let text = "a".repeat(500);
        assert!(!is_scanned_pdf(&text, 2));
    }

    #[test]
    fn is_scanned_pdf_zero_pages() {
        assert!(is_scanned_pdf("some text", 0));
    }

    #[test]
    fn is_scanned_pdf_separator_not_counted() {
        // The separator "\n---\n" should be removed before counting
        let text = "short\n---\ntext";
        assert!(is_scanned_pdf(text, 2));
    }

    #[test]
    fn is_password_protected_returns_false_for_missing_pdfium() {
        let fake_pdf = std::env::temp_dir().join("fake.pdf");
        let fake_lib = std::path::Path::new("/nonexistent/pdfium");
        // Should return false when PDFium library can't be loaded
        assert!(!is_password_protected(&fake_pdf, fake_lib));
    }

    #[test]
    fn try_passwords_returns_none_for_missing_pdfium() {
        let fake_pdf = std::env::temp_dir().join("fake.pdf");
        let fake_lib = std::path::Path::new("/nonexistent/pdfium");
        let passwords = vec!["secret".to_string(), "12345".to_string()];
        assert!(try_passwords(&fake_pdf, fake_lib, &passwords).is_none());
    }

    #[test]
    fn try_passwords_returns_none_for_empty_list() {
        let fake_pdf = std::env::temp_dir().join("fake.pdf");
        let fake_lib = std::path::Path::new("/nonexistent/pdfium");
        assert!(try_passwords(&fake_pdf, fake_lib, &[]).is_none());
    }
}
