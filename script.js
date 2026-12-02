(() => {
  const cfg = window.EVENT_CONFIG || {};

  // 1. 套用設定檔文字與連結
  const deadlineEl = document.getElementById('js-deadline');
  if (deadlineEl && cfg.registrationDeadline) {
    deadlineEl.textContent = cfg.registrationDeadline;
  }

  const isPlaceholder = (url) =>
    !url ||
    url.includes('REPLACE_WITH_YOUR_FORM_ID') ||
    url.includes('your-line-id') ||
    url.includes('your-page') ||
    url.includes('your-account');

  // 提示視窗邏輯
  const modal = document.getElementById('placeholder-modal');
  const modalMsg = document.getElementById('modal-message');
  const closeModal = () => {
    if (modal) modal.hidden = true;
  };

  document.getElementById('modal-close')?.addEventListener('click', closeModal);
  document.getElementById('modal-ok')?.addEventListener('click', closeModal);
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  const openPlaceholderModal = (label) => {
    if (!modal || !modalMsg) return;
    modalMsg.innerHTML = `目前「<strong>${label}</strong>」仍為範例預留網址。請打開資料夾中的 <code>config.js</code>，把對應網址換成你的正式連結就會直接跳轉喔！`;
    modal.hidden = false;
  };

  // 綁定所有報名按鈕 -> Google 表單（並送出 GA 事件統計）
  document.querySelectorAll('.js-register-link').forEach((link) => {
    const formUrl = cfg.registrationFormUrl;
    if (!isPlaceholder(formUrl)) {
      link.setAttribute('href', formUrl);
      link.setAttribute('target', '_blank');
      link.setAttribute('rel', 'noopener noreferrer');
      link.addEventListener('click', () => {
        if (typeof window.gtag === 'function') {
          window.gtag('event', 'click_register', {
            button_location: link.dataset.source || 'unknown',
          });
        }
      });
    } else {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        openPlaceholderModal('Google 報名表單');
      });
    }
  });

  // 綁定社群與聯絡資訊
  const contact = cfg.contact || {};
  const emailEl = document.getElementById('js-contact-email');
  if (emailEl && contact.email) {
    emailEl.textContent = `✉️ ${contact.email}`;
    emailEl.href = `mailto:${contact.email}`;
  }
  const phoneEl = document.getElementById('js-contact-phone');
  if (phoneEl && contact.phone) {
    phoneEl.textContent = `📞 ${contact.phone}`;
  }
  const hoursEl = document.getElementById('js-contact-hours');
  if (hoursEl && contact.serviceHours) {
    hoursEl.textContent = `🕒 ${contact.serviceHours}`;
  }

  const bindSocial = (id, url, label) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (!url) {
      el.style.display = 'none';
      return;
    }
    if (!isPlaceholder(url)) {
      el.href = url;
    } else {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        openPlaceholderModal(label);
      });
    }
  };

  bindSocial('js-line-link', contact.lineUrl, 'LINE 官方帳號');

  // 贊助單位（若有填寫則自動顯示）
  if (Array.isArray(cfg.sponsors) && cfg.sponsors.length > 0) {
    const group = document.getElementById('sponsors-group');
    const list = document.getElementById('sponsors-list');
    if (group && list) {
      group.hidden = false;
      cfg.sponsors.forEach((name) => {
        const span = document.createElement('span');
        span.className = 'org-badge';
        span.textContent = `✨ ${name}`;
        list.appendChild(span);
      });
    }
  }

  // 2. 倒數計時器
  const targetTime = new Date(cfg.eventStartISO || '2026-12-25T09:00:00+08:00').getTime();
  const updateCountdown = () => {
    const now = Date.now();
    const diff = Math.max(0, targetTime - now);
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
    const mins = Math.floor((diff / (1000 * 60)) % 60);
    const secs = Math.floor((diff / 1000) % 60);

    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(val).padStart(2, '0');
    };
    setVal('cd-days', days);
    setVal('cd-hours', hours);
    setVal('cd-mins', mins);
    setVal('cd-secs', secs);
  };
  updateCountdown();
  setInterval(updateCountdown, 1000);

  // 3. 導覽列滾動陰影 & 手機選單
  const header = document.getElementById('site-header');
  window.addEventListener(
    'scroll',
    () => {
      if (header) header.classList.toggle('is-scrolled', window.scrollY > 12);
    },
    { passive: true }
  );

  const menuToggle = document.getElementById('menu-toggle');
  const mobileNav = document.getElementById('mobile-nav');
  menuToggle?.addEventListener('click', () => {
    const isOpen = !mobileNav.hidden;
    mobileNav.hidden = isOpen;
    menuToggle.setAttribute('aria-expanded', String(!isOpen));
  });
  mobileNav?.querySelectorAll('a').forEach((a) => {
    a.addEventListener('click', () => {
      mobileNav.hidden = true;
      menuToggle?.setAttribute('aria-expanded', 'false');
    });
  });

  // 4. 關卡與競賽規章分頁切換
  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabPanels = document.querySelectorAll('.tab-panel');
  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      tabBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });
      tabPanels.forEach((panel) => {
        const match = panel.id === `panel-${target}`;
        panel.hidden = !match;
        panel.classList.toggle('is-active', match);
      });
    });
  });

  // 5. FAQ 手風琴折疊
  document.querySelectorAll('.faq-item').forEach((item) => {
    const trigger = item.querySelector('.faq-trigger');
    const content = item.querySelector('.faq-content');
    trigger?.addEventListener('click', () => {
      const willOpen = content.hidden;
      // 關閉其他已展開項目，保持畫面整潔
      document.querySelectorAll('.faq-item.is-open').forEach((openItem) => {
        if (openItem !== item) {
          openItem.classList.remove('is-open');
          openItem.querySelector('.faq-trigger')?.setAttribute('aria-expanded', 'false');
          const openContent = openItem.querySelector('.faq-content');
          if (openContent) openContent.hidden = true;
        }
      });
      item.classList.toggle('is-open', willOpen);
      trigger.setAttribute('aria-expanded', String(willOpen));
      content.hidden = !willOpen;
    });
  });
  // 6. 關卡圖示點擊放大燈箱
  const lightbox = document.getElementById('image-lightbox');
  const lightboxImg = document.getElementById('lightbox-img');
  const closeLightbox = () => {
    if (lightbox) lightbox.hidden = true;
  };
  document.getElementById('lightbox-close')?.addEventListener('click', closeLightbox);
  lightbox?.addEventListener('click', (e) => {
    if (e.target === lightbox) closeLightbox();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeLightbox();
      closeModal();
    }
  });
  document.querySelectorAll('.js-zoomable').forEach((wrap) => {
    const open = () => {
      const img = wrap.querySelector('img');
      if (!img || !lightbox || !lightboxImg) return;
      lightboxImg.src = img.src;
      lightboxImg.alt = img.alt;
      lightbox.hidden = false;
    };
    wrap.addEventListener('click', open);
    wrap.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open();
      }
    });
  });
  // 7. Hero 主視覺輕柔聖誕飄雪＋金色小星星
  const snowContainer = document.getElementById('hero-snow');
  if (snowContainer && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const flakes = ['❄', '❅', '✦', '❄', '•'];
    const count = window.innerWidth < 640 ? 18 : 30;
    for (let i = 0; i < count; i++) {
      const span = document.createElement('span');
      const symbol = flakes[i % flakes.length];
      span.className = symbol === '✦' ? 'snowflake is-star' : 'snowflake';
      span.textContent = symbol;
      span.style.left = `${Math.random() * 100}%`;
      span.style.fontSize = `${11 + Math.random() * 14}px`;
      span.style.animationDuration = `${6.5 + Math.random() * 7.5}s`;
      span.style.animationDelay = `${-Math.random() * 10}s`;
      snowContainer.appendChild(span);
    }
  }
})();
