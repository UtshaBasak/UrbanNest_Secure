import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rentTotal } from '../utils/rent.js';

const total = (start, end, rent = 3000) => rentTotal(rent, new Date(start), new Date(end));

test('whole calendar months cost the monthly rent', () => {
  assert.equal(total('2027-01-01', '2027-02-01'), 3000);
  assert.equal(total('2027-02-01', '2027-03-01'), 3000);
  assert.equal(total('2027-01-15', '2028-01-15'), 36000);
});

test('months are counted correctly from the last day of a month', () => {
  assert.equal(total('2027-01-31', '2027-02-28'), 3000);
  assert.equal(total('2027-01-31', '2027-03-31'), 6000);
});

test('extra days cost one thirtieth of the rent each', () => {
  assert.equal(total('2027-01-01', '2027-01-11'), 1000);
  assert.equal(total('2027-01-01', '2027-02-04'), 3300);
  assert.equal(total('2027-01-01', '2027-01-02', 1000), 33.33);
});

test('a started day counts as a day, and a free listing stays free', () => {
  assert.equal(total('2027-01-01T00:00:00Z', '2027-01-01T05:00:00Z'), 100);
  assert.equal(total('2027-01-01', '2027-06-01', 0), 0);
});
