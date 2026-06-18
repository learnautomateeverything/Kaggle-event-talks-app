/* ==========================================
   BigQuery Release Pulse - JavaScript Logic
   ========================================== */

document.addEventListener('DOMContentLoaded', () => {
    // State Management
    let allUpdates = [];
    let selectedUpdates = new Map(); // Using Map to keep order of selection
    let activeCategory = 'all';
    let searchQuery = '';

    // DOM Elements
    const feedLoader = document.getElementById('feed-loader');
    const feedError = document.getElementById('feed-error');
    const feedEmpty = document.getElementById('feed-empty');
    const feedStream = document.getElementById('feed-stream');
    const errorMessage = document.getElementById('error-message');
    const refreshBtn = document.getElementById('refresh-btn');
    const refreshIcon = document.getElementById('refresh-icon');
    const retryBtn = document.getElementById('retry-btn');
    const searchInput = document.getElementById('search-input');
    const clearSearchBtn = document.getElementById('clear-search-btn');
    const selectAllBtn = document.getElementById('select-all-btn');
    const clearSelectionBtn = document.getElementById('clear-selection-btn');
    const statusText = document.getElementById('status-text');
    
    // Metrics Elements
    const countAll = document.getElementById('count-all');
    const countFeature = document.getElementById('count-feature');
    const countAnnouncement = document.getElementById('count-announcement');
    const countIssue = document.getElementById('count-issue');
    const metricCards = document.querySelectorAll('.metric-card');
    
    const progressFeature = document.getElementById('progress-feature');
    const progressAnnouncement = document.getElementById('progress-announcement');
    const progressIssue = document.getElementById('progress-issue');

    // Composer Elements
    const composerEmpty = document.getElementById('composer-empty');
    const composerActive = document.getElementById('composer-active');
    const selectedCountBadge = document.getElementById('selected-count-badge');
    const tweetTextarea = document.getElementById('tweet-textarea');
    const charCounter = document.getElementById('char-counter');
    const progressCircle = document.getElementById('progress-circle');
    const tweetBtn = document.getElementById('tweet-btn');
    const toastContainer = document.getElementById('toast-container');

    // Initialize Lucide Icons
    lucide.createIcons();

    // Fetch Release Notes
    async function fetchReleaseNotes(forceRefresh = false) {
        setLoadingState(true);
        try {
            const url = `/api/release-notes${forceRefresh ? '?refresh=true' : ''}`;
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            const result = await response.json();
            
            if (result.status === 'success') {
                allUpdates = result.data;
                updateMetrics(allUpdates);
                renderFeed();
                
                // Update Sync Status
                const dateStr = result.last_updated || new Date().toLocaleTimeString();
                statusText.textContent = result.cached ? `Cached (Sync: ${dateStr})` : 'Live Synced';
                
                showToast(forceRefresh ? 'Feed refreshed successfully' : 'Feed loaded successfully');
            } else {
                throw new Error(result.message || 'Unknown backend error');
            }
        } catch (error) {
            console.error('Error fetching release notes:', error);
            setLoadingState(false);
            feedError.style.display = 'flex';
            errorMessage.textContent = error.message || 'Could not reach the Flask server.';
            showToast('Failed to sync release notes', 'error');
        }
    }

    // Set Loading state UI
    function setLoadingState(isLoading) {
        if (isLoading) {
            feedLoader.style.display = 'flex';
            feedError.style.display = 'none';
            feedEmpty.style.display = 'none';
            feedStream.style.display = 'none';
            refreshIcon.classList.add('spinning');
            refreshBtn.disabled = true;
        } else {
            feedLoader.style.display = 'none';
            refreshIcon.classList.remove('spinning');
            refreshBtn.disabled = false;
        }
    }

    // Calculate and Update Category Counts & Progress Bars
    function updateMetrics(updates) {
        const counts = {
            all: updates.length,
            Feature: 0,
            Announcement: 0,
            Issue: 0
        };

        updates.forEach(u => {
            if (counts[u.type] !== undefined) {
                counts[u.type]++;
            } else {
                // If it is another type or issue-like
                if (u.type.toLowerCase().includes('fix') || u.type.toLowerCase().includes('issue')) {
                    counts.Issue++;
                } else {
                    counts.Announcement++; // default fallback count
                }
            }
        });

        // Update UI
        countAll.textContent = counts.all;
        countFeature.textContent = counts.Feature;
        countAnnouncement.textContent = counts.Announcement;
        countIssue.textContent = counts.Issue;

        // Progress bars calculation
        if (counts.all > 0) {
            progressFeature.style.width = `${(counts.Feature / counts.all) * 100}%`;
            progressAnnouncement.style.width = `${(counts.Announcement / counts.all) * 100}%`;
            progressIssue.style.width = `${(counts.Issue / counts.all) * 100}%`;
        }
    }

    // Get Active Filtered Items
    function getFilteredUpdates() {
        return allUpdates.filter(update => {
            const matchesCategory = (activeCategory === 'all' || update.type === activeCategory);
            const matchesSearch = searchQuery === '' || 
                update.plain_text.toLowerCase().includes(searchQuery) ||
                update.type.toLowerCase().includes(searchQuery) ||
                update.date.toLowerCase().includes(searchQuery);
            return matchesCategory && matchesSearch;
        });
    }

    // Render Feed Stream
    function renderFeed() {
        setLoadingState(false);
        const filtered = getFilteredUpdates();
        feedStream.innerHTML = '';

        if (filtered.length === 0) {
            feedEmpty.style.display = 'flex';
            feedStream.style.display = 'none';
            return;
        }

        feedEmpty.style.display = 'none';
        feedStream.style.display = 'flex';

        filtered.forEach(update => {
            const isSelected = selectedUpdates.has(update.id);
            const card = document.createElement('div');
            card.className = `release-card ${isSelected ? 'selected-card' : ''}`;
            
            // Assign specific accent colors
            let accentColor = 'var(--color-primary)';
            let accentGlow = 'var(--color-primary-glow)';
            
            if (update.type === 'Feature') {
                accentColor = 'var(--color-feature)';
                accentGlow = 'var(--color-feature-glow)';
            } else if (update.type === 'Announcement') {
                accentColor = 'var(--color-announcement)';
                accentGlow = 'var(--color-announcement-glow)';
            } else if (update.type === 'Issue' || update.type === 'Fix') {
                accentColor = 'var(--color-issue)';
                accentGlow = 'var(--color-issue-glow)';
            } else if (update.type === 'Deprecation') {
                accentColor = 'var(--color-deprecation)';
                accentGlow = 'var(--color-deprecation-glow)';
            }

            card.style.setProperty('--card-accent-color', accentColor);
            card.style.setProperty('--card-accent-glow', accentGlow);
            card.dataset.id = update.id;

            card.innerHTML = `
                <div class="card-top">
                    <div class="meta-group">
                        <span class="date-badge">${update.date}</span>
                        <span class="category-badge">${update.type}</span>
                    </div>
                    <label class="checkbox-container">
                        <input type="checkbox" class="card-checkbox" ${isSelected ? 'checked' : ''}>
                        <span class="checkmark"></span>
                    </label>
                </div>
                <div class="card-content">
                    ${update.description}
                </div>
                <div class="card-footer">
                    <a href="${update.link}" target="_blank" class="card-link">
                        <span>Original Release Notes</span>
                        <i data-lucide="external-link"></i>
                    </a>
                    <div class="card-actions-right">
                        <button class="btn-card-action action-tweet">
                            <i data-lucide="twitter"></i>
                            <span>Quick Tweet</span>
                        </button>
                    </div>
                </div>
            `;

            // Setup Checkbox change handler
            const checkbox = card.querySelector('.card-checkbox');
            checkbox.addEventListener('change', (e) => {
                toggleSelection(update, e.target.checked);
            });

            // Quick Tweet Click
            const quickTweetBtn = card.querySelector('.action-tweet');
            quickTweetBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                // Select only this update
                selectedUpdates.clear();
                toggleSelection(update, true);
                // Trigger immediate click if wanted or focus composer
                tweetTextarea.focus();
                showToast('Composed Quick Tweet!');
            });

            // Click anywhere on card (except interactive elements) to toggle select
            card.addEventListener('click', (e) => {
                if (e.target.tagName !== 'A' && e.target.tagName !== 'INPUT' && !e.target.closest('a') && !e.target.closest('button') && !e.target.closest('.checkbox-container')) {
                    const nextChecked = !checkbox.checked;
                    checkbox.checked = nextChecked;
                    toggleSelection(update, nextChecked);
                }
            });

            feedStream.appendChild(card);
        });

        // Re-generate Lucide icons for new cards
        lucide.createIcons();
    }

    // Toggle item selection
    function toggleSelection(update, isChecked) {
        if (isChecked) {
            selectedUpdates.set(update.id, update);
        } else {
            selectedUpdates.delete(update.id);
        }
        
        // Visual Card State Sync
        const card = document.querySelector(`.release-card[data-id="${update.id}"]`);
        if (card) {
            if (isChecked) {
                card.classList.add('selected-card');
            } else {
                card.classList.remove('selected-card');
            }
            const checkbox = card.querySelector('.card-checkbox');
            if (checkbox) checkbox.checked = isChecked;
        }

        updateSelectionUI();
    }

    // Update the Tweets Composer Desk & State
    function updateSelectionUI() {
        const count = selectedUpdates.size;
        selectedCountBadge.textContent = `${count} selected`;
        clearSelectionBtn.disabled = count === 0;

        if (count === 0) {
            composerEmpty.style.display = 'flex';
            composerActive.style.display = 'none';
        } else {
            composerEmpty.style.display = 'none';
            composerActive.style.display = 'flex';
            
            // Format Tweet content based on selected items
            const generatedText = generateTweetText();
            tweetTextarea.value = generatedText;
            updateCharCounter();
        }
    }

    // Compose Tweet Content
    function generateTweetText() {
        const items = Array.from(selectedUpdates.values());
        if (items.length === 0) return '';

        // If only 1 update is selected
        if (items.length === 1) {
            const item = items[0];
            const cleanDesc = cleanTextForTweet(item.plain_text);
            const prefix = `📢 BigQuery ${item.type} (${item.date}):\n`;
            const linkText = `\n\nRead more: ${item.link || 'https://cloud.google.com/bigquery/docs/release-notes'}`;
            
            // Calculate budget for description
            const maxDescLen = 280 - prefix.length - linkText.length - 4; // 4 char buffer
            const truncatedDesc = cleanDesc.length > maxDescLen 
                ? cleanDesc.slice(0, maxDescLen - 3) + '...' 
                : cleanDesc;

            return `${prefix}${truncatedDesc}${linkText}`;
        }

        // If multiple updates are selected (bullet points)
        let header = `📢 BigQuery Release Updates:\n`;
        let footer = `\nRead more: https://cloud.google.com/bigquery/docs/release-notes`;
        
        // Space available for bullets
        let budget = 280 - header.length - footer.length - 10;
        let bulletsText = "";
        
        items.forEach((item, idx) => {
            const dateShort = item.date.split(',')[0].trim(); // June 17
            const cleanDesc = cleanTextForTweet(item.plain_text);
            
            // Build bullet line
            const bulletLine = `• [${item.type}] ${cleanDesc}`;
            
            // Check if we have budget
            if (budget > 30) {
                if (bulletLine.length + 1 <= budget) {
                    bulletsText += bulletLine + "\n";
                    budget -= (bulletLine.length + 1);
                } else {
                    // Try to truncate bullet line
                    const truncatedLine = bulletLine.slice(0, budget - 4) + '...\n';
                    bulletsText += truncatedLine;
                    budget = 0; // Out of budget
                }
            }
        });

        return `${header}${bulletsText.trim()}${footer}`;
    }

    // Clean text by stripping extra spaces, quotes, etc.
    function cleanTextForTweet(text) {
        return text
            .replace(/&quot;/g, '"')
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&#39;/g, "'")
            .replace(/\s+/g, ' ')
            .trim();
    }

    // Update Tweet Character Counter & Progress Circle
    function updateCharCounter() {
        const text = tweetTextarea.value;
        const remaining = 280 - text.length;
        charCounter.textContent = remaining;

        // Visual alerts based on remaining characters
        if (remaining < 0) {
            charCounter.classList.add('danger');
            charCounter.classList.remove('warning');
            tweetBtn.disabled = true;
        } else if (remaining <= 30) {
            charCounter.classList.add('warning');
            charCounter.classList.remove('danger');
            tweetBtn.disabled = false;
        } else {
            charCounter.classList.remove('warning', 'danger');
            tweetBtn.disabled = false;
        }

        // SVG Circle calculation
        // Radius r = 14, circumference C = 2 * pi * r = 87.96
        const circleRadius = 14;
        const circumference = 2 * Math.PI * circleRadius;
        
        progressCircle.style.strokeDasharray = `${circumference} ${circumference}`;
        
        let pct = Math.min(Math.max((text.length / 280), 0), 1);
        if (remaining < 0) pct = 1;
        const offset = circumference - (pct * circumference);
        progressCircle.style.strokeDashoffset = offset;

        // Change color of circle path when warning/danger
        if (remaining < 0) {
            progressCircle.style.stroke = 'var(--color-deprecation)';
        } else if (remaining <= 30) {
            progressCircle.style.stroke = 'var(--color-issue)';
        } else {
            progressCircle.style.stroke = 'var(--color-primary)';
        }
    }

    // Input event in composer
    tweetTextarea.addEventListener('input', updateCharCounter);

    // Event Handlers for Categories & Filters
    metricCards.forEach(card => {
        card.addEventListener('click', () => {
            // Remove active style from all
            metricCards.forEach(c => c.classList.remove('active-metric'));
            
            // Set active card styling
            card.classList.add('active-metric');
            activeCategory = card.dataset.filter;
            
            renderFeed();
        });
    });

    // Real-time Search functionality
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.toLowerCase().trim();
        clearSearchBtn.style.display = searchQuery ? 'block' : 'none';
        renderFeed();
    });

    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        clearSearchBtn.style.display = 'none';
        renderFeed();
        searchInput.focus();
    });

    // Selection Controls
    selectAllBtn.addEventListener('click', () => {
        const visible = getFilteredUpdates();
        if (visible.length === 0) return;
        
        visible.forEach(update => {
            toggleSelection(update, true);
        });
        showToast(`Selected all ${visible.length} visible updates`);
    });

    clearSelectionBtn.addEventListener('click', () => {
        selectedUpdates.clear();
        // Sync checkboxes in UI
        const checkboxes = document.querySelectorAll('.card-checkbox');
        checkboxes.forEach(c => c.checked = false);
        const cards = document.querySelectorAll('.release-card');
        cards.forEach(c => c.classList.remove('selected-card'));
        
        updateSelectionUI();
        showToast('Selection cleared');
    });

    // Refresh button
    refreshBtn.addEventListener('click', () => {
        fetchReleaseNotes(true);
    });

    // Retry error fetch
    retryBtn.addEventListener('click', () => {
        fetchReleaseNotes(true);
    });

    // X/Twitter Web Intent launch
    tweetBtn.addEventListener('click', () => {
        const text = tweetTextarea.value;
        if (!text) return;
        
        const twitterIntentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
        window.open(twitterIntentUrl, '_blank', 'width=600,height=400,resizable=yes');
        showToast('Opening X / Twitter Sharing Composer...');
    });

    // Toast helper system
    function showToast(message, type = 'success') {
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        
        const iconName = type === 'success' ? 'check-circle' : 'alert-circle';
        toast.innerHTML = `
            <i data-lucide="${iconName}"></i>
            <span>${message}</span>
        `;
        
        toastContainer.appendChild(toast);
        lucide.createIcons();

        // Remove toast after animation duration
        setTimeout(() => {
            toast.style.animation = 'slideIn 0.3s ease-out reverse forwards';
            setTimeout(() => {
                toast.remove();
            }, 300);
        }, 3000);
    }

    // Initial Fetch on load
    fetchReleaseNotes(false);
});
