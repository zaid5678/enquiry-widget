/**
 * EnquiryWidget Form Bridge — Universal Edition
 *
 * Add data-enquiry-bridge to ANY <form> element.
 * Every field is collected and sent to the backend as-is.
 * The AI reads whatever was submitted and generates a personalised reply.
 *
 * The only requirement: at least one field must contain an email address
 * so the auto-reply knows where to go.
 *
 * Configuration attributes on <form data-enquiry-bridge>:
 *   data-api                — API endpoint URL (required)
 *   data-success-message    — Text shown on success
 *   data-success-selector   — CSS selector for a success element to reveal
 *   data-error-selector     — CSS selector for an error element to reveal
 *   data-loading-class      — Class added to the submit button while loading
 *   data-hide-on-success    — Set to "false" to keep the form visible after success
 */

(function(window, document) {
  'use strict';

  // Fields to always skip (buttons, hidden internals, etc.)
  var SKIP_TYPES = ['submit', 'reset', 'button', 'image', 'file'];

  /**
   * Collect all filled fields from the form as a plain object.
   * Uses the field's name attribute as the key; falls back to id or type.
   */
  function collectFields(form) {
    var data = {};
    var elements = form.elements;

    for (var i = 0; i < elements.length; i++) {
      var el = elements[i];
      if (SKIP_TYPES.indexOf(el.type) !== -1) continue;
      if (el.disabled) continue;

      var key = (el.name || el.id || ('field_' + i)).trim();
      var value;

      if (el.type === 'checkbox') {
        value = el.checked ? (el.value || 'yes') : '';
      } else if (el.type === 'radio') {
        if (!el.checked) continue;
        value = el.value;
      } else {
        value = (el.value || '').trim();
      }

      if (!value) continue;

      // Handle multiple checkboxes with the same name (append)
      if (data[key] && el.type === 'checkbox') {
        data[key] = data[key] + ', ' + value;
      } else {
        data[key] = value;
      }
    }

    return data;
  }

  /**
   * Best-effort email detection from the collected fields.
   * Checks field names first, then falls back to scanning values.
   */
  function detectEmail(fields) {
    var EMAIL_NAME = /email|e[-_]?mail/i;
    var EMAIL_VALUE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    // 1. Prefer a field whose name clearly signals email
    var keys = Object.keys(fields);
    for (var i = 0; i < keys.length; i++) {
      if (EMAIL_NAME.test(keys[i])) return fields[keys[i]];
    }

    // 2. Fall back to any value that looks like an email
    for (var j = 0; j < keys.length; j++) {
      if (EMAIL_VALUE.test(fields[keys[j]])) return fields[keys[j]];
    }

    return null;
  }

  function initBridge(form) {
    var apiEndpoint     = form.getAttribute('data-api');
    if (!apiEndpoint) {
      console.warn('[EnquiryBridge] data-api attribute is required on the form element.');
      return;
    }

    var successMessage  = form.getAttribute('data-success-message') || 'Thank you! We\'ll be in touch shortly.';
    var successSelector = form.getAttribute('data-success-selector');
    var errorSelector   = form.getAttribute('data-error-selector');
    var loadingClass    = form.getAttribute('data-loading-class') || 'eq-bridge-loading';
    var hideOnSuccess   = form.getAttribute('data-hide-on-success') !== 'false';

    var submitBtn = form.querySelector('[type="submit"]');

    // Inject a minimal status element if no custom selectors are provided
    var statusEl = null;
    if (!successSelector && !errorSelector) {
      statusEl = document.createElement('div');
      statusEl.style.cssText = 'display:none;margin-top:12px;padding:12px 16px;font-size:14px;line-height:1.5;border-left:3px solid;';
      form.parentNode.insertBefore(statusEl, form.nextSibling);
    }

    function showStatus(msg, isError) {
      var target = isError
        ? (errorSelector ? document.querySelector(errorSelector) : null)
        : (successSelector ? document.querySelector(successSelector) : null);

      if (target) {
        target.style.display = '';
        target.textContent = msg;
        return;
      }

      if (statusEl) {
        statusEl.style.display = 'block';
        statusEl.textContent = msg;
        statusEl.style.borderLeftColor = isError ? '#C0392B' : '#7A8B6F';
        statusEl.style.background      = isError ? '#FDF2F2' : '#EFF2ED';
        statusEl.style.color           = isError ? '#922B21' : '#2D3B28';
      }
    }

    function clearStatus() {
      if (statusEl) { statusEl.style.display = 'none'; }
    }

    function clearFieldErrors() {
      form.querySelectorAll('.eq-bridge-field-error').forEach(function(el) { el.remove(); });
      form.querySelectorAll('.eq-bridge-input-error').forEach(function(el) {
        el.classList.remove('eq-bridge-input-error');
      });
    }

    function showFieldError(fieldName, message) {
      // Try to find the field by name or id
      var field = form.querySelector('[name="' + fieldName + '"]') ||
                  form.querySelector('#' + fieldName);
      if (!field) return;

      field.classList.add('eq-bridge-input-error');
      if (!field.nextElementSibling || !field.nextElementSibling.classList.contains('eq-bridge-field-error')) {
        var errEl = document.createElement('span');
        errEl.className = 'eq-bridge-field-error';
        errEl.style.cssText = 'display:block;font-size:12px;color:#C0392B;margin-top:4px;';
        errEl.textContent = message;
        field.parentNode.insertBefore(errEl, field.nextSibling);
      }
    }

    function setLoading(loading) {
      if (!submitBtn) return;
      submitBtn.disabled = loading;
      if (loading) {
        submitBtn.classList.add(loadingClass);
        submitBtn.dataset.eqOrig = submitBtn.textContent;
        submitBtn.textContent = submitBtn.getAttribute('data-loading-text') || 'Sending…';
      } else {
        submitBtn.classList.remove(loadingClass);
        if (submitBtn.dataset.eqOrig) submitBtn.textContent = submitBtn.dataset.eqOrig;
      }
    }

    form.addEventListener('submit', function(e) {
      e.preventDefault();
      clearStatus();
      clearFieldErrors();

      var fields = collectFields(form);
      var email  = detectEmail(fields);

      if (!email) {
        showStatus('Please include your email address so we can get back to you.', true);
        return;
      }

      // Attach detected email separately so the server always has it
      var payload = {
        _fields: fields,
        _email:  email,
      };

      setLoading(true);

      fetch(apiEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
        .then(function(res) {
          return res.json().then(function(body) { return { status: res.status, body: body }; });
        })
        .then(function(result) {
          setLoading(false);

          if (result.status === 429) {
            showStatus(result.body.error || 'Too many submissions. Please try again later.', true);
            return;
          }

          if (result.status === 422 && result.body.errors) {
            result.body.errors.forEach(function(err) { showFieldError(err.field, err.message); });
            return;
          }

          if (!result.body.success) throw new Error('server-error');

          // Success
          if (hideOnSuccess) form.style.display = 'none';
          showStatus(successMessage, false);
          form.classList.add('eq-bridge-submitted');
          form.dispatchEvent(new CustomEvent('enquiry:success', { bubbles: true, detail: fields }));
        })
        .catch(function() {
          setLoading(false);
          showStatus('Something went wrong. Please try again or contact us directly.', true);
        });
    });
  }

  function autoInitBridges() {
    document.querySelectorAll('form[data-enquiry-bridge]').forEach(initBridge);
  }

  window.EnquiryBridge = { init: initBridge, autoInit: autoInitBridges };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', autoInitBridges);
  } else {
    autoInitBridges();
  }

})(window, document);
