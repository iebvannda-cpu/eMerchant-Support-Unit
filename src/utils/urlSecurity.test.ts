import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeHttpUrl, sanitizeWebsiteField } from './urlSecurity';

test('sanitizeHttpUrl allows only http and https URLs and blocks dangerous schemes', () => {
  assert.equal(
    sanitizeHttpUrl('https://order.mimocafe.kh/menu'),
    'https://order.mimocafe.kh/menu',
  );
  assert.equal(
    sanitizeHttpUrl('http://merchant.example.com'),
    'http://merchant.example.com/',
  );
  assert.equal(sanitizeHttpUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeHttpUrl('JAVASCRIPT:alert(document.cookie)'), null);
  assert.equal(sanitizeHttpUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeHttpUrl('vbscript:msgbox(1)'), null);
  assert.equal(sanitizeHttpUrl('//evil.example.com'), null);
  assert.equal(sanitizeHttpUrl('N/A'), null);
  assert.equal(sanitizeHttpUrl(''), null);
});

test('sanitizeWebsiteField upgrades bare hostnames and rejects dangerous schemes', () => {
  assert.equal(sanitizeWebsiteField('N/A'), 'N/A');
  assert.equal(sanitizeWebsiteField(''), 'N/A');
  assert.equal(
    sanitizeWebsiteField('shop.example.kh'),
    'https://shop.example.kh/',
  );
  assert.equal(sanitizeWebsiteField('javascript:alert(1)'), 'N/A');
  assert.equal(sanitizeWebsiteField('data:text/html,test'), 'N/A');
});
