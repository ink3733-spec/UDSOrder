/**
 * Global Loader Management
 * Functions to show and hide the cartoon cooking loader
 */

window.showLoader = () => {
    const loader = document.getElementById('cookingLoader');
    if (loader) {
        loader.classList.add('active');
    } else {
        console.warn('Cooking loader element not found in DOM.');
    }
};

window.hideLoader = () => {
    const loader = document.getElementById('cookingLoader');
    if (loader) {
        loader.classList.remove('active');
    }
};

// Auto-inject loader HTML if it doesn't exist (optional but safer)
document.addEventListener('DOMContentLoaded', () => {
    if (!document.getElementById('cookingLoader')) {
        const loaderHTML = `
            <div id="cookingLoader" class="loader-overlay">
                <div class="cooking-container">
                    <div class="steam"></div>
                    <div class="steam"></div>
                    <div class="steam"></div>
                    <div class="pan"></div>
                    <div class="food"></div>
                </div>
                <div class="loader-text">กำลังปรุงความอร่อย...</div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', loaderHTML);
    }
});
