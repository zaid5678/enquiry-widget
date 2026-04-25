/**
 * EnquiryWidget Form Bridge
 *
 * Connects any existing HTML form to the EnquiryWidget backend.
 * Add data-enquiry-bridge to your <form> element — the bridge does the rest.
 *
 * Field name mapping (use these name="" attributes on your inputs):
 *   name            — required
 *   email           — required
 *   message         — required
 *   phone           — optional
 *   eventType       — optional
 *   preferredDate   — optional
 *   guestCount      — optional
 *   budgetRange     — optional
 *   referralSource  — optional
 *
 * Configuration attributes on <form data-enquiry-bridge>:
 *   data-api                 — API endpoint URL (required)
 *   data-success-message     — Text to show after successful submission
 *   data-success-selector    — CSS selector for a success element to reveal (optional)
 *   data-error-selector      — CSS selector for an error element to reveal (optional)
 *   data-loading-class       — Class added to the submit button during loading
 *   data-success-class       — Class added to the form on success
 */

(function(window, document) {
  'use strict';

  function initBridge(form) {
    var apiEndpoint = form.getAttribute('data-api');
    if (!apiEndpoint) {
      console.warn('[EnquiryBridge] data-api attribute is required on the form element.');
      return;
    }

    var successMessage   = form.getAttribute('data-success-message') || 'Thank you! We’ll be in touch shortly.';
    var successSelector  = form.getAttribute('data-success-selector');
    var errorSelector    = form.getAttribute('data-error-selector');
    var loadingClass     = form.getAttribute('data-loading-class') || 'eq-bridge-loading';
    var successClass     = form.getAttribute('data-success-class') || 'eq-bridge-submitted';

    var submitBtn = form.querySelector('[type="submit"]');

    // Inject a minimal status element if no custom selectors are provided
    var statusEl = null;
    if (!successSelector && !errorSelector) {
      statusEl = document.createElement('div');
      statusEl.className = 'eq-bridge-status';
      statusEl.style.cssText = 'display:none;margin-top:12px;padding:12px 16px;font-size:14px;line-height:1.5;';
      form.appendChild(statusEl);
    }

    function showStatus(msg, isError) {
      if (successSelector && !isError) {
        var el = document.querySelector(successSelector);
        if (el) { el.style.display = ''; el.textContent = msg; }
        return;
      }
      if (errorSelector && isError) {
        var el = document.querySelector(errorSelector);
        if (el) { el.style.display = ''; el.textContent = msg; }
        return;
      }
      if (statusEl) {
        statusEl.style.display = 'block';
        statusEl.textContent = msg;
        if (isError) {
          statusEl.style.background = '#FDF2F2';
          statusEl.style.borderLeft = '3px solid #C0392B';
          statusEl.style.color = '#922B21';
        } else {
          statusEl.style.background = '#EFF2ED';
          statusEl.style.borderLeft = '3px solid #7A8B6F';
          statusEl.style.color = '#2D3B28';
        }
      }
    }

    function clearStatus() {
      if (statusEl) { statusEl.style.display = 'none'; statusEl.textContent = ''; }
    }

    function clearFieldErrors() {
      form.querySelectorAll('.eq-bridge-field-error').forEach(function(el) { el.remove(); });
      form.querySelectorAll('.eq-bridge-input-error').forEach(function(el) {
        el.classList.remove('eq-bridge-input-error');
      });
    }

    function showFieldError(fieldName, message) {
      var field = form.querySelector('[name="' + fieldName + '"]');
      if (!field) return;
      field.classList.add('eq-bridge-input-error');
      // Only add if not already there
      if (!field.nextElementSibling || !field.nextElementSibling.classList.contains('eq-bridge-field-error')) {
        var errEl = document.createElement('span');
        errEl.className = 'eq-bridge-field-error';
        errEl.style.cssText = 'display:block;font-size:12px;color:#C0392B;margin-top:4px;';
        errEl.textContent = message;
        field.parentNode.insertBefore(errEl, field.nextSibling);
      }
    }

    function setLoading(loading) {
      if (submitBtn) {
        submitBtn.disabled = loading;
        if (loading) {
          submitBtn.classList.add(loadingClass);
          submitBtn.dataset.eqOrigText = submitBtn.textContent;
          submitBtn.textContent = submitBtn.getAttribute('data-loading-text') || 'Sending…';
        } else {
          submitBtn.classList.remove(loadingClass);
          if (submitBtn.dataset.eqOrigText) {
            submitBtn.textContent = submitBtn.dataset.eqOrigText;
          }
        }
      }
    }

    function collectData() {
      var fields = ['name', 'email', 'phone', 'eventType', 'preferredDate',
                    'guestCount', 'budgetRange', 'message', 'referralSource'];
      var data = {};
      fields.forEach(function(f) {
        var el = form.querySelector('[name="' + f + '"]');
        if (el) {
          var val = el.value.trim();
          data[f] = val || null;
        }
      });
      return data;
    }

    form.addEventListener('submit', function(e) {
      e.preventDefault();
      clearStatus();
      clearFieldErrors();

      var data = collectData();

      // Client-side required checks before hitting the server
      var hasError = false;
      if (!data.name) { showFieldError('name', 'Name is required.'); hasError = true; }
      if (!data.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
        showFieldError('email', 'Please enter a valid email address.'); hasError = true;
      }
      if (!data.message || data.message.length < 10) {
        showFieldError('message', 'Please describe your event (at least a few words).'); hasError = true;
      }
      if (hasError) return;

      setLoading(true);

      fetch(apiEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      })
        .then(function(res) {
          return res.json().then(function(body) { return { status: res.status, body: body }; });
        })
        .then(function(result) {
          setLoading(false);
          if (result.status === 422 && result.body.errors) {
            result.body.errors.forEach(function(err) {
              showFieldError(err.field, err.message);
            });
            return;
          }
          if (result.status === 429) {
            showStatus(result.body.error || 'Too many submissions. Please try again later.', true);
            return;
          }
          if (!result.body.success) {
            throw new Error('server-error');
          }
          // Success
          form.classList.add(successClass);
          if (form.getAttribute('data-hide-on-success') !== 'false') {
            form.style.display = 'none';
          }
          showStatus(successMessage, false);

          // Dispatch a custom event so page JS can react
          form.dispatchEvent(new CustomEvent('enquiry:success', { bubbles: true, detail: data }));
        })
        .catch(function() {
          setLoading(false);
          showStatus('Something went wrong. Please try again, or contact us directly.', true);
        });
    });
  }

  function autoInitBridges() {
    document.querySelectorAll('form[data-enquiry-bridge]').forEach(initBridge);
  }

  // Expose for manual init
  window.EnquiryBridge = { init: initBridge, autoInit: autoInitBridges };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', autoInitBridges);
  } else {
    autoInitBridges();
  }

})(window, document);
