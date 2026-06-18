import os
import re
import time
import requests
import xml.etree.ElementTree as ET
from flask import Flask, render_template, jsonify, request

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
CACHE_DURATION = 600  # 10 minutes cache duration

# Global in-memory cache
_cache = {
    "data": None,
    "last_updated": 0
}

def parse_release_notes(xml_content):
    try:
        root = ET.fromstring(xml_content)
    except Exception as e:
        print(f"Error parsing XML: {e}")
        return []

    namespace = {'atom': 'http://www.w3.org/2005/Atom'}
    parsed_entries = []

    for entry in root.findall('atom:entry', namespace):
        # Extract date from title
        title_elem = entry.find('atom:title', namespace)
        date_str = title_elem.text.strip() if title_elem is not None else "Unknown Date"

        # ISO format update date
        updated_elem = entry.find('atom:updated', namespace)
        updated_str = updated_elem.text.strip() if updated_elem is not None else ""

        # Link to original release notes
        link_elem = entry.find('atom:link[@rel="alternate"]', namespace)
        link_href = link_elem.attrib.get('href') if link_elem is not None else ""

        # Content HTML
        content_elem = entry.find('atom:content', namespace)
        content_html = content_elem.text if content_elem is not None else ""

        # Parse sub-updates (split by <h3> headings)
        h3_pattern = re.compile(r'<h3>(.*?)</h3>(.*?)(?=<h3>|$)', re.DOTALL)
        matches = h3_pattern.findall(content_html)

        if not matches:
            # Fallback for entries with no <h3> headings
            entry_id_elem = entry.find('atom:id', namespace)
            entry_id = entry_id_elem.text.strip() if entry_id_elem is not None else str(time.time())
            
            # Extract plain text for Tweeting (strip HTML tags)
            plain_desc = re.sub('<[^<]+?>', '', content_html).strip()
            plain_desc = re.sub(r'\s+', ' ', plain_desc)
            
            parsed_entries.append({
                'id': entry_id,
                'date': date_str,
                'updated': updated_str,
                'link': link_href,
                'type': 'Update',
                'description': content_html.strip(),
                'plain_text': plain_desc
            })
        else:
            for idx, (update_type, update_desc) in enumerate(matches):
                update_type = update_type.strip()
                update_desc = update_desc.strip()
                
                entry_id_elem = entry.find('atom:id', namespace)
                entry_id = entry_id_elem.text.strip() if entry_id_elem is not None else str(time.time())
                sub_id = f"{entry_id}#{idx}"

                # Extract plain text for Tweeting (strip HTML tags)
                plain_desc = re.sub('<[^<]+?>', '', update_desc).strip()
                plain_desc = re.sub(r'\s+', ' ', plain_desc)

                parsed_entries.append({
                    'id': sub_id,
                    'date': date_str,
                    'updated': updated_str,
                    'link': link_href,
                    'type': update_type,
                    'description': update_desc,
                    'plain_text': plain_desc
                })

    return parsed_entries

def fetch_feed_data(force=False):
    now = time.time()
    # Return cache if valid and not forced
    if not force and _cache["data"] and (now - _cache["last_updated"] < CACHE_DURATION):
        return _cache["data"], True

    try:
        # User-Agent header to behave nicely
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36'
        }
        response = requests.get(FEED_URL, headers=headers, timeout=10)
        response.raise_for_status()
        xml_content = response.content
        
        parsed_data = parse_release_notes(xml_content)
        if parsed_data:
            _cache["data"] = parsed_data
            _cache["last_updated"] = now
            return parsed_data, False
    except Exception as e:
        print(f"Network error fetching feed: {e}")
        # Return stale cache on error if available
        if _cache["data"]:
            return _cache["data"], True
        raise e

    raise Exception("Failed to fetch and parse release notes feed.")

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    try:
        data, is_cached = fetch_feed_data(force=force_refresh)
        return jsonify({
            'status': 'success',
            'cached': is_cached,
            'last_updated': time.strftime('%Y-%m-%d %H:%M:%S', time.localtime(_cache["last_updated"])),
            'data': data
        })
    except Exception as e:
        return jsonify({
            'status': 'error',
            'message': str(e)
        }), 500

if __name__ == '__main__':
    app.run(debug=True, host='127.0.0.1', port=5000)
