// ── Font Injection ─────────────────────────────────────────────────────────────
(function injectFonts() {
  var id = 'eq-google-fonts';
  if (document.getElementById(id)) return;
  var link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = 'https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,300;0,9..40,400;0,9..40,500;0,9..40,600;1,9..40,400&family=Fraunces:ital,opsz,wght@0,9..144,400;0,9..144,600;1,9..144,400&display=swap';
  document.head.appendChild(link);
})();

// ── Utilities ──────────────────────────────────────────────────────────────────
function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function el(tag, attrs, children) {
  var node = document.createElement(tag);
  if (attrs) {
    Object.keys(attrs).forEach(function(k) {
      if (k === 'className') { node.className = attrs[k]; }
      else if (k === 'textContent') { node.textContent = attrs[k]; }
      else if (k === 'innerHTML') { node.innerHTML = attrs[k]; }
      else { node.setAttribute(k, attrs[k]); }
    });
  }
  if (children) {
    (Array.isArray(children) ? children : [children]).forEach(function(c) {
      if (c) node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
  }
  return node;
}

function buildSelectOptions(values, placeholder) {
  var html = '<option value="">' + esc(placeholder) + '</option>';
  values.forEach(function(v) {
    html += '<option value="' + esc(v) + '">' + esc(v) + '</option>';
  });
  return html;
}

// ── Widget Builder ─────────────────────────────────────────────────────────────
function buildWidget(host, config) {
  // Shadow DOM
  var shadow = host.attachShadow({ mode: 'open' });

  // Inject styles
  var styleEl = document.createElement('style');
  styleEl.textContent = getWidgetCSS(config.accentColor);
  shadow.appendChild(styleEl);

  // ── Outer wrapper
  var wrapper = el('div', { className: 'eq-widget' });
  shadow.appendChild(wrapper);

  // ── Form inner (fades out on success)
  var formInner = el('div', { className: 'eq-form-inner' });
  wrapper.appendChild(formInner);

  // Header
  var header = el('div', { className: 'eq-header' });
  formInner.appendChild(header);

  var titleEl = el('h1', { className: 'eq-title', textContent: config.title });
  header.appendChild(titleEl);

  if (config.subtitle) {
    var subtitleEl = el('p', { className: 'eq-subtitle', textContent: config.subtitle });
    header.appendChild(subtitleEl);
  }

  // ── Form
  var form = el('form', { id: 'eq-form', novalidate: 'true' });
  formInner.appendChild(form);

  // Helper: create a labelled field group
  function fieldGroup(labelText, inputEl, id, optional, hint) {
    var group = el('div', { className: 'eq-field-group' });
    var label = el('label', { className: 'eq-label', 'for': id });
    label.textContent = labelText;
    if (optional) {
      var tag = el('span', { className: 'eq-optional-tag', textContent: 'optional' });
      label.appendChild(tag);
    }
    group.appendChild(label);
    group.appendChild(inputEl);
    var errEl = el('div', { className: 'eq-field-error', id: id + '-error' });
    group.appendChild(errEl);
    return group;
  }

  function input(id, type, placeholder, required) {
    return el('input', {
      className: 'eq-input',
      id: id,
      name: id,
      type: type || 'text',
      placeholder: placeholder || '',
      autocomplete: 'off',
      required: required ? 'true' : null
    });
  }

  function selectWrap(id, values, placeholder) {
    var wrap = el('div', { className: 'eq-select-wrap' });
    var sel = el('select', {
      className: 'eq-select',
      id: id,
      name: id,
      innerHTML: buildSelectOptions(values, placeholder)
    });
    wrap.appendChild(sel);
    return wrap;
  }

  // ── Section: Your Information
  var sectionYou = el('div', { className: 'eq-section' });
  sectionYou.innerHTML = '<span class="eq-section-label">Your Information</span><div class="eq-section-line"></div>';
  form.appendChild(sectionYou);

  var nameInput = input('name', 'text', 'Your full name', true);
  form.appendChild(fieldGroup('Name', nameInput, 'name', false));

  var emailInput = input('email', 'email', 'your@email.com', true);
  form.appendChild(fieldGroup('Email', emailInput, 'email', false));

  var phoneInput = input('phone', 'tel', '+44 7700 000000', false);
  form.appendChild(fieldGroup('Phone', phoneInput, 'phone', true));

  // ── Section: Event Details
  var sectionEvent = el('div', { className: 'eq-section' });
  sectionEvent.innerHTML = '<span class="eq-section-label">Event Details</span><div class="eq-section-line"></div>';
  form.appendChild(sectionEvent);

  // Event type + date in a row
  var row1 = el('div', { className: 'eq-field-row' });
  var eventTypeSel = selectWrap('eventType', config.eventTypes, 'Select event type');
  var eventTypeGroup = fieldGroup('Event Type', eventTypeSel, 'eventType', true);
  row1.appendChild(eventTypeGroup);

  var dateInput = input('preferredDate', 'date', '', false);
  var dateGroup = fieldGroup('Preferred Date', dateInput, 'preferredDate', true);
  row1.appendChild(dateGroup);
  form.appendChild(row1);

  // Guests + budget in a row
  var row2 = el('div', { className: 'eq-field-row' });
  var guestInput = input('guestCount', 'number', 'e.g. 80', false);
  guestInput.setAttribute('min', '1');
  guestInput.setAttribute('max', '10000');
  var guestGroup = fieldGroup('Number of Guests', guestInput, 'guestCount', true);
  row2.appendChild(guestGroup);

  var budgetSel = selectWrap('budgetRange', config.budgetRanges, 'Select a range');
  var budgetGroup = fieldGroup('Budget Range', budgetSel, 'budgetRange', true);
  row2.appendChild(budgetGroup);
  form.appendChild(row2);

  // ── Section: Your Message
  var sectionMsg = el('div', { className: 'eq-section' });
  sectionMsg.innerHTML = '<span class="eq-section-label">Your Message</span><div class="eq-section-line"></div>';
  form.appendChild(sectionMsg);

  // Textarea with accent bar
  var msgGroup = el('div', { className: 'eq-field-group' });
  var msgLabel = el('label', { className: 'eq-label', 'for': 'message', textContent: 'Tell us about your event' });
  msgGroup.appendChild(msgLabel);

  var msgWrap = el('div', { className: 'eq-textarea-wrap' });
  var accentBar = el('div', { className: 'eq-textarea-accent' });
  msgWrap.appendChild(accentBar);
  var msgTextarea = el('textarea', {
    className: 'eq-textarea',
    id: 'message',
    name: 'message',
    placeholder: 'Describe your vision, any special requirements, the atmosphere you're after… the more you share, the better we can help.',
    required: 'true',
    rows: '5'
  });
  msgWrap.appendChild(msgTextarea);
  msgGroup.appendChild(msgWrap);

  var charCount = el('div', { className: 'eq-char-count', textContent: '0 / 3000' });
  msgGroup.appendChild(charCount);

  var msgErr = el('div', { className: 'eq-field-error', id: 'message-error' });
  msgGroup.appendChild(msgErr);
  form.appendChild(msgGroup);

  msgTextarea.addEventListener('input', function() {
    var len = msgTextarea.value.length;
    charCount.textContent = len + ' / 3000';
    charCount.classList.toggle('eq-warn', len > 2700);
  });

  // ── Section: How Did You Hear?
  var sectionRef = el('div', { className: 'eq-section' });
  sectionRef.innerHTML = '<span class="eq-section-label">One More Thing</span><div class="eq-section-line"></div>';
  form.appendChild(sectionRef);

  var refSel = selectWrap('referralSource', config.referralSources, 'Select an option');
  form.appendChild(fieldGroup('How did you hear about us?', refSel, 'referralSource', true));

  // ── Submit area
  var submitWrap = el('div', { className: 'eq-submit-wrap' });
  var submitBtn = el('button', { className: 'eq-submit', type: 'submit' });
  var submitText = el('span', { className: 'eq-submit-text', textContent: 'Send Enquiry' });
  var dotsWrap = el('span', { className: 'eq-dots' });
  dotsWrap.innerHTML = '<span></span><span></span><span></span>';
  submitBtn.appendChild(submitText);
  submitBtn.appendChild(dotsWrap);
  submitWrap.appendChild(submitBtn);

  var globalErr = el('div', { className: 'eq-global-error', id: 'eq-global-error' });
  submitWrap.appendChild(globalErr);

  form.appendChild(submitWrap);

  // Branding
  if (config.showBranding) {
    var branding = el('div', { className: 'eq-branding' });
    branding.innerHTML = 'Powered by <a href="#" target="_blank" rel="noopener">EnquiryWidget</a>';
    formInner.appendChild(branding);
  }

  // ── Success State
  var successEl = el('div', { className: 'eq-success' });
  successEl.innerHTML =
    '<div class="eq-check">' +
      '<svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">' +
        '<polyline points="4 11 9 16 18 7"/>' +
      '</svg>' +
    '</div>' +
    '<p class="eq-success-title">' + esc(config.successMessage) + '</p>' +
    '<p class="eq-success-msg">' + esc(config.successSubMessage) + '</p>';
  wrapper.appendChild(successEl);

  // ── Validation ─────────────────────────────────────────────────────────────
  function showFieldError(fieldId, msg) {
    var input = shadow.getElementById(fieldId);
    var err = shadow.getElementById(fieldId + '-error');
    if (input) input.classList.add('eq-error');
    if (err) { err.textContent = msg; err.classList.add('visible'); }
  }

  function clearFieldError(fieldId) {
    var input = shadow.getElementById(fieldId);
    var err = shadow.getElementById(fieldId + '-error');
    if (input) input.classList.remove('eq-error');
    if (err) { err.textContent = ''; err.classList.remove('visible'); }
  }

  function clearAllErrors() {
    ['name','email','phone','message'].forEach(clearFieldError);
    globalErr.classList.remove('visible');
  }

  function validate(data) {
    var valid = true;
    if (!data.name || data.name.trim().length < 2) {
      showFieldError('name', 'Please enter your full name.');
      valid = false;
    }
    if (!data.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
      showFieldError('email', 'Please enter a valid email address.');
      valid = false;
    }
    if (!data.message || data.message.trim().length < 10) {
      showFieldError('message', 'Please describe your event in at least a few words.');
      valid = false;
    }
    if (data.message && data.message.trim().length > 3000) {
      showFieldError('message', 'Please keep your message under 3000 characters.');
      valid = false;
    }
    return valid;
  }

  // ── Form Submission ────────────────────────────────────────────────────────
  form.addEventListener('submit', function(e) {
    e.preventDefault();
    clearAllErrors();

    var data = {
      name: nameInput.value.trim(),
      email: emailInput.value.trim(),
      phone: phoneInput.value.trim() || null,
      eventType: shadow.getElementById('eventType') ? shadow.getElementById('eventType').value || null : null,
      preferredDate: dateInput.value || null,
      guestCount: guestInput.value || null,
      budgetRange: shadow.getElementById('budgetRange') ? shadow.getElementById('budgetRange').value || null : null,
      message: msgTextarea.value.trim(),
      referralSource: shadow.getElementById('referralSource') ? shadow.getElementById('referralSource').value || null : null
    };

    if (!validate(data)) return;

    // Loading state
    submitBtn.disabled = true;
    submitBtn.classList.add('loading');

    fetch(config.apiEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    })
      .then(function(res) {
        return res.json().then(function(body) { return { status: res.status, body: body }; });
      })
      .then(function(result) {
        if (result.status === 422 && result.body.errors) {
          // Server-side validation errors
          result.body.errors.forEach(function(err) {
            showFieldError(err.field, err.message);
          });
          submitBtn.disabled = false;
          submitBtn.classList.remove('loading');
          return;
        }
        if (result.status === 429) {
          globalErr.textContent = result.body.error || 'Too many submissions. Please try again later.';
          globalErr.classList.add('visible');
          submitBtn.disabled = false;
          submitBtn.classList.remove('loading');
          return;
        }
        if (!result.body.success) {
          throw new Error('Server returned failure');
        }
        // Success
        formInner.classList.add('fade-out');
        setTimeout(function() {
          formInner.style.display = 'none';
          successEl.classList.add('visible');
        }, 320);
      })
      .catch(function(err) {
        console.error('[EnquiryWidget] Submission error:', err);
        globalErr.textContent = 'Something went wrong. Please try again, or contact us directly.';
        globalErr.classList.add('visible');
        submitBtn.disabled = false;
        submitBtn.classList.remove('loading');
      });
  });

  // Real-time error clearing on input
  [nameInput, emailInput, phoneInput, msgTextarea].forEach(function(input) {
    input.addEventListener('input', function() {
      clearFieldError(input.id || input.name);
    });
  });
}

// ── Public API ─────────────────────────────────────────────────────────────────
var EnquiryWidget = {
  init: function(userConfig) {
    var config = {};
    Object.keys(ENQUIRY_DEFAULTS).forEach(function(k) { config[k] = ENQUIRY_DEFAULTS[k]; });
    if (userConfig) {
      Object.keys(userConfig).forEach(function(k) { config[k] = userConfig[k]; });
    }

    var target = typeof config.target === 'string'
      ? document.querySelector(config.target)
      : config.target;

    if (!target) {
      console.warn('[EnquiryWidget] Target element not found:', config.target);
      return;
    }

    buildWidget(target, config);
  },

  // Auto-init from data attributes on the script tag
  autoInit: function() {
    var scripts = document.querySelectorAll('script[data-api]');
    scripts.forEach(function(script) {
      var targetSel = script.getAttribute('data-target') || '#enquiry-form';
      var target = document.querySelector(targetSel);
      if (!target) return;

      var cfg = { target: target };
      var map = {
        'data-api': 'apiEndpoint',
        'data-accent': 'accentColor',
        'data-title': 'title',
        'data-subtitle': 'subtitle',
        'data-success-message': 'successMessage',
        'data-show-branding': 'showBranding'
      };

      Object.keys(map).forEach(function(attr) {
        var val = script.getAttribute(attr);
        if (val !== null) cfg[map[attr]] = val;
      });

      var eventTypes = script.getAttribute('data-event-types');
      if (eventTypes) cfg.eventTypes = eventTypes.split(',').map(function(s) { return s.trim(); });

      var budgetRanges = script.getAttribute('data-budget-ranges');
      if (budgetRanges) cfg.budgetRanges = budgetRanges.split(',').map(function(s) { return s.trim(); });

      var referralSources = script.getAttribute('data-referral-sources');
      if (referralSources) cfg.referralSources = referralSources.split(',').map(function(s) { return s.trim(); });

      EnquiryWidget.init(cfg);
    });
  }
};

// Auto-init when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', EnquiryWidget.autoInit);
} else {
  EnquiryWidget.autoInit();
}
