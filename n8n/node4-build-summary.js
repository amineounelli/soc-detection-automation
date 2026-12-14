// Node 4: "Build Summary" (n8n Code node, mode: Run Once for All Items, JavaScript)
const ioc = $('Extract IOC').first().json;
const vt = $input.first().json;
const stats = (vt && vt.data && vt.data.attributes && vt.data.attributes.last_analysis_stats) || null;
let verdict = 'unknown';
if (stats) {
  if (stats.malicious >= 5) verdict = 'malicious';
  else if (stats.malicious > 0 || stats.suspicious > 0) verdict = 'suspicious';
  else verdict = 'benign';
}
const summary = stats
  ? `${ioc.type} ${ioc.indicator}: ${verdict} (malicious=${stats.malicious}, suspicious=${stats.suspicious}, harmless=${stats.harmless}, undetected=${stats.undetected}) from search "${ioc.search_name}"`
  : `${ioc.type} ${ioc.indicator}: no VirusTotal data (unknown) from search "${ioc.search_name}"`;
return [{ json: { search_name: ioc.search_name, indicator: ioc.indicator, type: ioc.type, vt_stats: stats, verdict, summary } }];
