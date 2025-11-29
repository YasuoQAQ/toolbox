// ========== 导航切换 ==========
document.querySelectorAll('.nav-item').forEach(item => {
  item.addEventListener('click', () => {
    document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
    document.querySelectorAll('.tool-panel').forEach(p => p.classList.remove('active'));
    item.classList.add('active');
    document.getElementById(item.dataset.tool).classList.add('active');
  });
});

// ========== 工具1: 代理端口生成器 ==========
document.getElementById('pp-file').addEventListener('change', e => {
  const file = e.target.files[0];
  if (file) {
    const reader = new FileReader();
    reader.onload = e => document.getElementById('pp-yaml').value = e.target.result;
    reader.readAsText(file);
  }
});

function simplifyRemark(name) {
  if (['过期', '流量', '地址', '订阅', 'http'].some(x => name.includes(x))) return name;
  
  const flagMatch = name.match(/([\u{1F1E0}-\u{1F1FF}]{2})\s*([^\s\-]+)/u);
  let country = flagMatch ? flagMatch[1] + flagMatch[2] : '';
  
  const tags = [];
  if (name.includes('非原生')) tags.push('非原生');
  else if (name.includes('原生')) tags.push('原生');
  if (name.includes('家宽') || name.includes('住宅')) tags.push('家宽');
  if (name.includes('ISP')) tags.push('ISP');
  if (name.includes('大宽带')) tags.push('大宽带');
  
  if (country) return tags.length ? `${country}|${tags.join('|')}` : country;
  return name;
}

function ppGenerate() {
  const yaml = document.getElementById('pp-yaml').value.trim();
  const ip = document.getElementById('pp-ip').value.trim();
  
  if (!yaml) { alert('请先选择文件或粘贴 YAML 内容'); return; }
  
  try {
    const data = jsyaml.load(yaml);
    const listeners = data.listeners || [];
    
    if (!listeners.length) { alert('YAML 中没有找到 listeners'); return; }
    
    const lines = listeners.map(item => {
      const port = item.port || '';
      const remark = simplifyRemark(item.proxy || '');
      return `${ip}:${port}[]{${remark}}`;
    });
    
    document.getElementById('pp-output').value = lines.join('\n');
  } catch (e) {
    alert('YAML 解析错误: ' + e.message);
  }
}

function ppCopy() {
  const output = document.getElementById('pp-output');
  if (output.value) {
    navigator.clipboard.writeText(output.value);
    alert('已复制到剪贴板');
  }
}

function ppClear() {
  document.getElementById('pp-yaml').value = '';
  document.getElementById('pp-output').value = '';
}

// ========== 工具2: 代理列表筛选器 ==========
let pfProxies = [];

// 数量选择切换
document.querySelectorAll('input[name="pf-count"]').forEach(radio => {
  radio.addEventListener('change', () => {
    document.getElementById('pf-count-num').style.display = 
      document.querySelector('input[name="pf-count"]:checked').value === 'custom' ? 'block' : 'none';
  });
});

// 文件加载
document.getElementById('pf-file').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  
  const reader = new FileReader();
  reader.onload = e => {
    const content = e.target.result;
    const isCSV = file.name.toLowerCase().endsWith('.csv');
    
    if (isCSV) {
      pfProxies = parseCSV(content);
    } else {
      pfProxies = parseTXT(content);
    }
    
    // 显示统计
    const stats = document.getElementById('pf-stats');
    stats.style.display = 'block';
    stats.textContent = `✓ 已加载 ${pfProxies.length} 个代理节点`;
    
    // 预览前5个
    updatePreview();
  };
  reader.readAsText(file);
});

function parseCSV(content) {
  const lines = content.trim().split('\n');
  if (lines.length < 2) return [];
  
  const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
  const proxies = [];
  
  for (let i = 1; i < lines.length; i++) {
    const values = parseCSVLine(lines[i]);
    if (values.length >= headers.length) {
      const proxy = {};
      headers.forEach((h, idx) => proxy[h] = values[idx] || '');
      proxies.push(proxy);
    }
  }
  return proxies;
}

function parseCSVLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  
  for (let char of line) {
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

function parseTXT(content) {
  const lines = content.trim().split('\n');
  const proxies = [];
  
  for (let line of lines) {
    line = line.trim();
    if (!line || line.startsWith('#')) continue;
    
    let host, port, username = '', password = '';
    
    if (line.includes('@')) {
      // 格式: username:password@host:port
      const [auth, server] = line.split('@');
      [username, password] = auth.split(':');
      [host, port] = server.split(':');
    } else {
      const parts = line.split(':');
      if (parts.length >= 4) {
        [host, port, username] = parts;
        password = parts.slice(3).join(':');
      } else if (parts.length >= 2) {
        [host, port] = parts;
      } else {
        continue;
      }
    }
    
    proxies.push({ host: host?.trim(), port: port?.trim(), username: username?.trim(), password: password?.trim() });
  }
  return proxies;
}

function updatePreview() {
  const output = document.getElementById('pf-output');
  if (!pfProxies.length) {
    output.value = '没有数据';
    return;
  }
  
  const preview = pfProxies.slice(0, 5);
  let text = `前 ${preview.length} 个节点预览:\n\n`;
  preview.forEach((p, i) => {
    text += `${i + 1}. ${p.host}:${p.port}\n`;
    if (p.username) text += `   用户名: ${p.username}\n`;
    text += '\n';
  });
  output.value = text;
}

function pfExport() {
  if (!pfProxies.length) { alert('请先加载代理文件'); return; }
  
  let selected = [...pfProxies];
  
  // 随机打乱
  if (document.querySelector('input[name="pf-strategy"]:checked').value === 'random') {
    for (let i = selected.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [selected[i], selected[j]] = [selected[j], selected[i]];
    }
  }
  
  // 数量限制
  if (document.querySelector('input[name="pf-count"]:checked').value === 'custom') {
    const count = parseInt(document.getElementById('pf-count-num').value) || 100;
    selected = selected.slice(0, count);
  }
  
  // 格式化输出
  const format = document.querySelector('input[name="pf-format"]:checked').value;
  let result;
  
  if (format === 'csv') {
    const headers = ['host', 'port', 'username', 'password'];
    result = headers.join(',') + '\n';
    result += selected.map(p => headers.map(h => p[h] || '').join(',')).join('\n');
  } else {
    result = selected.map(p => {
      if (p.username && p.password) {
        return `${p.host}:${p.port}:${p.username}:${p.password}`;
      }
      return `${p.host}:${p.port}`;
    }).join('\n');
  }
  
  document.getElementById('pf-output').value = result;
  document.getElementById('pf-stats').textContent = `✓ 已筛选 ${selected.length} 个节点`;
}

function pfCopy() {
  const output = document.getElementById('pf-output');
  if (output.value) {
    navigator.clipboard.writeText(output.value);
    alert('已复制到剪贴板');
  }
}

function pfClear() {
  pfProxies = [];
  document.getElementById('pf-file').value = '';
  document.getElementById('pf-output').value = '';
  document.getElementById('pf-stats').style.display = 'none';
}
