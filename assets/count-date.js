(function (root) {
  'use strict';

  const TIME_ZONE = 'America/Vancouver';
  const DATE = /^\d{4}-\d{2}-\d{2}$/;

  function pad(value) {
    return String(value).padStart(2, '0');
  }

  function validDate(date) {
    return typeof date === 'string' && DATE.test(date) && !Number.isNaN(Date.parse(date + 'T00:00:00Z')) && new Date(date + 'T00:00:00Z').toISOString().slice(0, 10) === date;
  }

  function vancouverYMD(now) {
    const instant = now instanceof Date ? now : new Date(now == null ? Date.now() : now);
    if (Number.isNaN(instant.getTime())) throw new Error('Choose a valid clock time.');
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(instant);
    const read = type => Number(parts.find(part => part.type === type).value);
    return {year: read('year'), month: read('month'), day: read('day')};
  }

  // Month-end count date is the 1st. From the 25th, staff prepare the next
  // month. From the 1st through the 24th, the current month's 1st stays open,
  // matching the invitation window on the 1st through the 9th.
  function monthEndCountDate(now) {
    const today = vancouverYMD(now);
    let year = today.year;
    let month = today.month;
    if (today.day >= 25) {
      month += 1;
      if (month === 13) {
        month = 1;
        year += 1;
      }
    }
    return year + '-' + pad(month) + '-01';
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

  function searchParams(search) {
    try {
      const text = String(search || '');
      return new URLSearchParams(text.charAt(0) === '?' ? text.slice(1) : text);
    } catch (error) {
      return new URLSearchParams();
    }
  }

  function resolveCountDate(options) {
    const settings = options || {};
    const params = searchParams(settings.search);
    const fromUrl = params.get('date') || params.get('count_date') || '';
    if (validDate(fromUrl)) return fromUrl;
    const override = settings.config && settings.config.count_date_override;
    if (validDate(override || '')) return override;
    return monthEndCountDate(settings.now);
  }

  function storagePrefix(storeId, demo) {
    return 'nowops.inventory.v3.' + storeId + '.' + (demo ? 'demo' : 'live') + '.';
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

  const api = {
    TIME_ZONE,
    validDate,
    vancouverYMD,
    monthEndCountDate,
    cutoffText,
    resolveCountDate,
    storagePrefix,
    previousSavedDate
  };
  root.NowOpsCountDate = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
