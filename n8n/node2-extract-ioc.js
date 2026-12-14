// Node 2: "Extract IOC" (n8n Code node, mode: Run Once for All Items, JavaScript)
const body = $input.first().json.body || {};
const r = body.result || {};
const indicator = r.sha256 || r.src_ip || '';
const type = r.sha256 ? 'file' : 'ip';
return [{ json: { search_name: body.search_name || 'unknown', indicator, type } }];
