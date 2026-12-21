import { test } from 'node:test'
import assert from 'node:assert/strict'
import { intlPhone } from './phone.js'

test('Ukrainian numbers become +380…', () => {
  assert.equal(intlPhone('067 111 22 33'), '+380671112233')
  assert.equal(intlPhone('380671112233'), '+380671112233')
  assert.equal(intlPhone('+38 (067) 111-22-33'), '+380671112233')
  assert.equal(intlPhone('671112233'), '+380671112233')
  assert.equal(intlPhone(''), '')
  assert.equal(intlPhone('+48 123 456 789'), '+48123456789')
})
