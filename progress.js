/* ===== CC 创业训练营 · 进度追踪系统 =====
 * 纯前端 localStorage 方案，无需后端
 * 支持作品集自动读取（通过 raw.githubusercontent.com 跨域）
 */

const CC = {
  STORAGE_KEY: 'cc_progress',
  PORTFOLIO_KEY: 'cc_portfolio_url',

  // 关卡定义
  LEVELS: [
    { id: 0, title: '贪吃蛇游戏', type: 'manual' },
    { id: 1, title: '个人作品集', type: 'portfolio' },
    { id: 2, title: '商业落地页', type: 'auto' },
    { id: 3, title: '实用工具网站', type: 'auto' },
    { id: 4, title: '自动化脚本', type: 'auto' },
    { id: 5, title: '知识付费产品', type: 'auto' }
  ],

  // ===== 读取所有进度 =====
  getProgress() {
    try {
      return JSON.parse(localStorage.getItem(this.STORAGE_KEY) || '{}');
    } catch { return {}; }
  },

  // ===== 保存单关进度 =====
  saveLevel(levelId, data) {
    const all = this.getProgress();
    all[levelId] = { ...all[levelId], ...data, date: data.date || new Date().toISOString().slice(0, 10) };
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(all));
  },

  // ===== 删除单关进度（取消通关）=====
  clearLevel(levelId) {
    const all = this.getProgress();
    delete all[levelId];
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(all));
  },

  // ===== 读取作品集 URL =====
  getPortfolioUrl() {
    const all = this.getProgress();
    return (all[1] && all[1].url) || localStorage.getItem(this.PORTFOLIO_KEY) || '';
  },

  // ===== 某关是否已完成 =====
  isCompleted(levelId) {
    const all = this.getProgress();
    return !!(all[levelId] && all[levelId].completed);
  },

  // ===== 已通关数量 =====
  completedCount() {
    return this.LEVELS.filter(l => this.isCompleted(l.id)).length;
  },

  // ===== 从作品集自动读取所有项目链接 =====
  // 将 username.github.io/repo/ 转为 raw.githubusercontent.com/username/repo/main/index.html
  async fetchPortfolioLinks(portfolioUrl) {
    if (!portfolioUrl) return [];
    // 解析 username.github.io/repo/ 格式
    const match = portfolioUrl.match(/([\w-]+)\.github\.io\/([\w-]+)/);
    if (!match) throw new Error('作品集网址格式不正确，需要类似 https://用户名.github.io/portfolio/');

    const [, username, repo] = match;
    const rawUrl = `https://raw.githubusercontent.com/${username}/${repo}/main/index.html`;

    const resp = await fetch(rawUrl);
    if (!resp.ok) throw new Error(`无法读取作品集（HTTP ${resp.status}）`);
    const html = await resp.text();

    // 解析所有链接
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const links = [];

    doc.querySelectorAll('a[href]').forEach(a => {
      const href = a.getAttribute('href');
      const text = (a.textContent || '').trim().replace(/\s+/g, ' ');
      // 筛选 github.io 链接（排除 portfolio 本身）
      if (href && href.includes('github.io') && !href.includes(`/${repo}/`)) {
        links.push({ url: href, title: text || href });
      }
    });

    // 去重
    const seen = new Set();
    return links.filter(l => {
      if (seen.has(l.url)) return false;
      seen.add(l.url);
      return true;
    });
  },

  // ===== 更新关卡顶部状态提示 =====
  updateTopStatus(levelId, completed, data) {
    const el = document.getElementById('level-top-status');
    if (!el) return;
    if (completed) {
      el.className = 'callout callout-success';
      el.innerHTML = `<span>✅</span><div><strong>已通关</strong>${data.url ? ` — <a href="${data.url}" target="_blank" style="color:var(--green)">查看通关作品 →</a>` : ''}</div>`;
    } else {
      el.className = 'callout callout-info';
    }
  },

  // ===== 渲染通关卡片（插入到关卡页面底部）=====
  renderCompletionCard(levelId) {
    const level = this.LEVELS[levelId];
    const completed = this.isCompleted(levelId);
    const existing = this.getProgress()[levelId] || {};
    const portfolioUrl = this.getPortfolioUrl();

    // 更新顶部状态提示
    this.updateTopStatus(levelId, completed, existing);

    const container = document.getElementById('completion-section');
    if (!container) return;

    if (completed) {
      container.innerHTML = `
        <div class="complete-card done">
          <div class="complete-badge">✓ 已通关</div>
          <div class="complete-info">
            <p class="complete-title">${level.title} · 通关成功！</p>
            ${existing.url ? `<a href="${existing.url}" target="_blank" class="complete-link">🔗 ${existing.url}</a>` : ''}
            <p class="complete-date">通关日期：${existing.date}</p>
          </div>
          <button class="btn btn-secondary complete-undo" onclick="CC.undoComplete(${levelId})">取消通关</button>
        </div>
      `;
      return;
    }

    // 未通关 — 根据 type 显示不同表单
    if (level.type === 'manual' || level.type === 'portfolio') {
      // 手动输入网址
      const isPortfolio = level.type === 'portfolio';
      container.innerHTML = `
        <div class="complete-card">
          <div class="complete-badge pending">⏳ 等待通关</div>
          <p class="complete-hint">${isPortfolio ? '完成作品集部署后，填入你的作品集网址：' : '完成游戏部署后，填入你的游戏网址：'}</p>
          <div class="complete-form">
            <input type="url" id="complete-url" placeholder="https://用户名.github.io/${isPortfolio ? 'portfolio' : 'snake-game'}/" class="complete-input">
            <button class="btn btn-green" onclick="CC.confirmManual(${levelId})">✓ 确认通关</button>
          </div>
          ${isPortfolio ? '<p class="complete-note">💡 填入作品集网址后，后续关卡将自动从这里读取你的作品</p>' : ''}
        </div>
      `;
    } else {
      // 自动读取模式
      if (!portfolioUrl) {
        container.innerHTML = `
          <div class="complete-card">
            <div class="complete-badge pending">⏳ 等待通关</div>
            <p class="complete-hint">需要先完成第1关（作品集），才能自动读取作品</p>
            <a href="level-1.html" class="btn btn-secondary">→ 去做第1关</a>
          </div>
        `;
      } else {
        container.innerHTML = `
          <div class="complete-card">
            <div class="complete-badge pending">⏳ 等待通关</div>
            <p class="complete-hint">从你的作品集自动检测到的作品链接：</p>
            <div id="auto-links" class="auto-links"><p class="loading-text">正在读取作品集...</p></div>
            <div class="complete-form" style="margin-top:12px;">
              <input type="url" id="complete-url" placeholder="或手动输入网址" class="complete-input">
              <button class="btn btn-green" onclick="CC.confirmManual(${levelId})">✓ 手动确认</button>
            </div>
            <p class="complete-note">💡 没看到你的作品？先把新作品添加到作品集页面并推送到 GitHub，然后刷新本页</p>
          </div>
        `;
        // 自动拉取
        this.autoFetchLinks(levelId, portfolioUrl);
      }
    }
  },

  // ===== 自动拉取作品集链接并渲染选择器 =====
  async autoFetchLinks(levelId, portfolioUrl) {
    const container = document.getElementById('auto-links');
    if (!container) return;
    try {
      const links = await this.fetchPortfolioLinks(portfolioUrl);
      if (links.length === 0) {
        container.innerHTML = '<p class="loading-text">未在作品集中检测到项目链接，请在下方手动输入</p>';
        return;
      }
      container.innerHTML = links.map(l => `
        <div class="auto-link-item" onclick="CC.selectLink(${levelId}, '${l.url.replace(/'/g, "\\'")}', this)">
          <span class="auto-link-title">${l.title}</span>
          <span class="auto-link-url">${l.url}</span>
          <span class="auto-link-btn">选择 →</span>
        </div>
      `).join('');
    } catch (err) {
      container.innerHTML = `<p class="loading-text error">读取失败：${err.message}<br>请在下方手动输入网址</p>`;
    }
  },

  // ===== 选择自动检测到的链接 =====
  selectLink(levelId, url, el) {
    // 高亮选中
    document.querySelectorAll('.auto-link-item').forEach(item => item.classList.remove('selected'));
    el.classList.add('selected');
    // 填入输入框
    const input = document.getElementById('complete-url');
    if (input) input.value = url;
    // 直接确认
    this.confirmManual(levelId);
  },

  // ===== 手动确认通关 =====
  confirmManual(levelId) {
    const input = document.getElementById('complete-url');
    const url = input ? input.value.trim() : '';
    if (!url) {
      this.toast('请输入你的作品网址', 'warning');
      input && input.focus();
      return;
    }
    if (!url.startsWith('http')) {
      this.toast('网址需要以 https:// 开头', 'warning');
      return;
    }
    this.saveLevel(levelId, { completed: true, url: url });
    this.toast('🎉 通关成功！', 'success');
    setTimeout(() => this.renderCompletionCard(levelId), 600);
  },

  // ===== 取消通关 =====
  undoComplete(levelId) {
    this.clearLevel(levelId);
    this.renderCompletionCard(levelId);
  },

  // ===== 轻提示 =====
  toast(msg, type = 'info') {
    const t = document.createElement('div');
    t.className = `cc-toast cc-toast-${type}`;
    t.textContent = msg;
    document.body.appendChild(t);
    requestAnimationFrame(() => t.classList.add('show'));
    setTimeout(() => {
      t.classList.remove('show');
      setTimeout(() => t.remove(), 300);
    }, 2500);
  },

  // ===== 更新主页进度 =====
  renderIndexProgress() {
    const all = this.getProgress();
    const total = this.LEVELS.length;
    const completed = this.completedCount();

    // 进度数字
    const countEl = document.getElementById('progress-count');
    if (countEl) countEl.textContent = `${completed} / ${total}`;

    // 进度条
    const bar = document.getElementById('progressBar');
    if (bar) {
      const pct = total > 0 ? (completed / total * 100) : 0;
      setTimeout(() => { bar.style.width = pct + '%'; }, 300);
    }

    // 统计
    const stats = document.getElementById('progress-stats');
    if (stats) {
      const currentLevel = this.LEVELS.find(l => !this.isCompleted(l.id));
      const currentCount = currentLevel ? 1 : 0;
      const lockedCount = total - completed - currentCount;
      stats.innerHTML = `
        <div class="stat-item"><span class="stat-dot done"></span> 已通关 ${completed}</div>
        <div class="stat-item"><span class="stat-dot current"></span> 进行中 ${currentCount}</div>
        <div class="stat-item"><span class="stat-dot locked"></span> 未解锁 ${lockedCount}</div>
      `;
    }

    // 更新每个关卡卡片
    this.LEVELS.forEach(level => {
      const card = document.getElementById(`level-card-${level.id}`);
      if (!card) return;

      const badge = card.querySelector('.badge');
      const completed = this.isCompleted(level.id);
      const data = all[level.id] || {};

      // 清除旧状态类
      card.classList.remove('done', 'current', 'locked');

      if (completed) {
        card.classList.add('done');
        if (badge) {
          badge.className = 'badge done';
          badge.textContent = '✓ 已通关';
        }
        // 更新"体验作品"链接
        const workLink = card.querySelector('.work-link');
        if (workLink && data.url) {
          workLink.href = data.url;
          workLink.style.display = '';
        }
      } else {
        // 找到第一个未完成的关卡 = current，其余 = locked
        const firstIncomplete = this.LEVELS.find(l => !this.isCompleted(l.id));
        if (firstIncomplete && firstIncomplete.id === level.id) {
          card.classList.add('current');
          if (badge) {
            badge.className = 'badge current';
            badge.textContent = '⚡ 进行中';
          }
        } else {
          card.classList.add('locked');
          if (badge) {
            badge.className = 'badge locked';
            badge.textContent = '🔒 未解锁';
          }
        }
      }
    });
  }
};

// 首次访问引导：如果没有进度记录，展示空状态
document.addEventListener('DOMContentLoaded', () => {
  // 如果是主页（有 progressBar），渲染主页进度
  if (document.getElementById('progressBar')) {
    CC.renderIndexProgress();
  }
  // 如果是关卡页（有 completion-section），渲染通关卡片
  if (document.getElementById('completion-section')) {
    const levelId = parseInt(document.body.dataset.level || '0');
    CC.renderCompletionCard(levelId);
  }
});
