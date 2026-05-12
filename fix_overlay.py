with open('src/OverlayApp.jsx', 'r', encoding='utf-8') as f:
    content = f.read()

marker = 'function TechMetric({ icon: Icon, label, value, color })'
idx = content.rfind(marker)
if idx < 0:
    print("ERROR: TechMetric not found"); exit(1)

# Go backwards from TechMetric to find the comment start
comment_start = content.rfind('/*', 0, idx)
# Go back more to find the last </div> before the comment
# We need to find the point right after "</div>\n" (the second closing div of the reasoning section)
search_area = content[comment_start-200:comment_start]
# Find the last newline before the comment
last_nl = content.rfind('\n', 0, comment_start)
# Go back one more line
prev_nl = content.rfind('\n', 0, last_nl)
# The cut point: after the closing </div> lines, before the comment
cut_point = last_nl + 1  # Start of the blank line before the comment

replacement = """\r
              {/* SCAN COUNTER */}\r
              {isReading && (\r
                <div className="ov-scan-info">\r
                  <Radar size={10} />\r
                  <span>{scanCount} frames scanned</span>\r
                </div>\r
              )}\r
            </motion.div>\r
          )}\r
        </AnimatePresence>\r
\r
        {/* ACTION BUTTON */}\r
        <div className="ov-action-section overlay-no-drag">\r
          <button\r
            className={`ov-action-btn ${isReading ? 'active' : ''}`}\r
            disabled={busy}\r
            onClick={isReading ? stopReading : startReading}\r
          >\r
            <span className="ov-action-icon">\r
              {isReading ? <Pause size={13} /> : <Play size={13} />}\r
            </span>\r
            {isReading ? 'PAUSE AI VISION' : 'START AI VISION'}\r
            {isReading && <span className="ov-action-live-dot" />}\r
          </button>\r
        </div>\r
      </motion.section>\r
    </div>\r
  )\r
}\r
\r
/* Tech Metric */\r
const TechMetric = memo(function TechMetric({ icon: Icon, label, value, color }) {\r
  return (\r
    <div className="ov-tech-metric">\r
      <div className="ov-tech-metric-header">\r
        <Icon size={10} style={{ color }} />\r
        <span>{label}</span>\r
      </div>\r
      <p className="ov-tech-metric-value">{value}</p>\r
    </div>\r
  )\r
})\r
"""

new_content = content[:cut_point] + replacement
with open('src/OverlayApp.jsx', 'w', encoding='utf-8') as f:
    f.write(new_content)
print(f"SUCCESS: Fixed OverlayApp.jsx (cut at {cut_point}, new length {len(new_content)})")
