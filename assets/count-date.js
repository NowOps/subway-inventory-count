(function (root) {
  'use strict';

  const DATE = /^\d{4}-\d{2}-\d{2}$/;
  const MISSING_DATE_MESSAGE = 'This inventory link is missing the count date. Contact Andrew for the current inventory link.';

  function validDate(date) {
    return typeof date === 'string' && DATE.test(date) && !Number.isNaN(Date.parse(date + 'T00:00:00Z')) && new Date(date + 'T00:00:00Z').toISOString().slice(0, 10) === date;
  }

  function cutoffText(date) {
    if (!validDate(date)) return 'Count the stock on hand for the date shown.';
    const label = new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC',
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric'
    }).format(new Date(date + 'T12:00:00Z'));
    return 'Complete and submit by 8 AM Vancouver time, ' + label + '.';
  }

  function paramsFrom(text, stripHash) {
    try {
      let value = String(text || '');
      if (stripHash && value.charAt(0) === '#') value = value.slice(1);
      if (!stripHash && value.charAt(0) === '?') value = value.slice(1);
      return new URLSearchParams(value);
    } catch (error) {
      return new URLSearchParams();
    }
  }

  function dateFromParams(params) {
    const value = params.get('date') || params.get('count_date') || '';
    return validDate(value) ? value : '';
  }

  function sessionDateKey(storeId, demo) {
    return 'nowops.inventory.submit-date.' + storeId + '.' + (demo ? 'demo' : 'live');
  }

  function storagePrefix(storeId, demo) {
    return 'nowops.inventory.v3.' + storeId + '.' + (demo ? 'demo' : 'live') + '.';
  }

  function persistInvitationDate(storage, storeId, demo, date) {
    if (!storage || !validDate(date)) return;
    try {
      storage.setItem(sessionDateKey(storeId, demo), date);
    } catch (error) {}
  }

  function readPersistedDate(storage, storeId, demo) {
    if (!storage) return '';
    try {
      const saved = storage.getItem(sessionDateKey(storeId, demo)) || '';
      return validDate(saved) ? saved : '';
    } catch (error) {
      return '';
    }
  }

  // The issued invitation link is the source of the count date. Do not guess
  // from the phone clock. Query or hash date/count_date wins, then the date
  // saved for this browser session after the invitation was opened, then an
  // optional config override. An empty result means the page must stop.
  function resolveCountDate(options) {
    const settings = options || {};
    const fromSearch = dateFromParams(paramsFrom(settings.search, false));
    const fromHash = dateFromParams(paramsFrom(settings.hash, true));
    const fromLink = fromSearch || fromHash;
    if (fromLink) {
      persistInvitationDate(settings.session, settings.storeId, settings.demo, fromLink);
      return fromLink;
    }
    const persisted = readPersistedDate(settings.session, settings.storeId, settings.demo);
    if (persisted) return persisted;
    const override = settings.config && settings.config.count_date_override;
    if (validDate(override || '')) return override;
    return '';
  }

  function previousSavedDate(storage, storeId, demo) {
    if (!storage) return '';
    try {
      const last = storage.getItem(storagePrefix(storeId, demo) + 'last_date') || '';
      return validDate(last) ? last : '';
    } catch (error) {
      return '';
    }
  }

  function savedCountKey(storeId, demo, date) {
    return storagePrefix(storeId, demo) + date;
  }

  const api = {
    validDate,
    cutoffText,
    resolveCountDate,
    storagePrefix,
    previousSavedDate,
    savedCountKey,
    sessionDateKey,
    MISSING_DATE_MESSAGE
  };
  root.NowOpsCountDate = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
