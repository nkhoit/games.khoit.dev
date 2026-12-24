'use strict';
exports.owner = function owner(header) {
  try {
    const p = JSON.parse(Buffer.from(header, 'base64').toString('utf8'));
    return p.identityProvider === 'github' && p.userDetails?.toLowerCase() === 'nkhoit' &&
      typeof p.userId === 'string' && !!p.userId && Array.isArray(p.userRoles) && p.userRoles.includes('authenticated');
  } catch { return false; }
};
