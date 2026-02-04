window.GDS_URL = "https://script.google.com/macros/s/AKfycby7PQzquvr5N7i1HKtvQtmevcQ2o7hl4FVE1DpjURnmXu6Aw_tfia0DjSanWEyLv3-Z/exec";

function extractDriveFileId(url) {
    if (!url) return null;
    const match = url.match(/\/d\/([^/=]+)/) || url.match(/[?&]id=([^&]+)/);
    return match ? match[1] : null;
}

async function uploadFileToDrive(file, category = "others", oldFileUrl = null) {
    if (!window.GDS_URL || window.GDS_URL.includes("YOUR_APPS_SCRIPT_URL_HERE")) {
        console.error("GDS_URL not configured");
        return null;
    }

    const deleteId = extractDriveFileId(oldFileUrl);

    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = async () => {
            const base64 = reader.result.split(',')[1];
            try {
                const response = await fetch(window.GDS_URL, {
                    method: 'POST',
                    body: JSON.stringify({
                        name: file.name,
                        type: file.type,
                        base64: base64,
                        category: category,
                        deleteFileId: deleteId
                    })
                });
                const result = await response.json();
                if (result.success) {
                    resolve(result.url);
                } else {
                    reject(result.error);
                }
            } catch (err) {
                reject(err);
            }
        };
        reader.onerror = (err) => reject(err);
    });
}

// Export if used as module, but since current files are a mix, we just leave them as global functions for now
// or wrap them in a window object if needed.
window.uploadFileToDrive = uploadFileToDrive;
window.extractDriveFileId = extractDriveFileId;
