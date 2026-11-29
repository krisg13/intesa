import { expect, test } from 'vitest';
import { toNode, toRow, type PersonRow } from '@/data/rows';

const row: PersonRow = { id: '7b0c2a6e-1111-4222-8333-444455556666', owner_id: 'o', name: 'Maya Chen', title: 'Designer', company: 'Notion', school: '', city: 'Austin', tags: ['design'], ring: 2,
  work_email: 'maya@notion.so', personal_email: '', phone: '', linkedin: '', facebook: '', instagram: '', x_handle: '@maya', met_where: 'SXSW', met_when: 'Mar 2026',
  sources: ['Phone contacts'], email_count: 14, last_contact: '2025-11-20', created_by: 'ec00622c', created_at: '2026-11-07T00:00:00Z', updated_at: '2026-11-07T00:00:00Z' };

test('a database row becomes a person, with the app\'s field names', () => {
  expect(toNode(row)).toMatchObject({ id: row.id, name: 'Maya Chen', ring: 2, degree: 2, workEmail: 'maya@notion.so', xhandle: '@maya', where: 'SXSW', when: 'Mar 2026', by: 'ec00622c', sources: ['Phone contacts'], emailCount: 14, lastOn: '2025-11-20', lastContact: 'Nov 20, 2025' });
});
test('a person becomes a row without the columns the database fills in', () => {
  const back = toRow(toNode(row));
  expect(back).toMatchObject({ id: row.id, name: 'Maya Chen', ring: 2, work_email: 'maya@notion.so', x_handle: '@maya', met_where: 'SXSW', met_when: 'Mar 2026', tags: ['design'], email_count: 14, last_contact: '2025-11-20' });
  expect(back).not.toHaveProperty('owner_id'); expect(back).not.toHaveProperty('created_by'); expect(back).not.toHaveProperty('created_at');
});
test('a person with no name is saved as "Someone" rather than rejected', () => {
  expect(toRow({ ...toNode(row), name: '' }).name).toBe('Someone');
});
