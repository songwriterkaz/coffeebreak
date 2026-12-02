import test from 'node:test';
import assert from 'node:assert/strict';
import { buildV15Args, clearVocalStyle } from './studio-core.js';

test('a sung request asks the engine for a clear lead vocal', () => {
  const style = clearVocalStyle('upbeat pop, female vocal, 110 BPM', '[verse]\nSing it sweet');
  assert.match(style, /upbeat pop/);
  assert.match(style, /clear lead vocal/);
  assert.match(style, /intelligible words/);
  assert.ok(style.length <= 500);
});

test('an instrumental request does not grow a vocal instruction', () => {
  assert.equal(clearVocalStyle('soft piano', '[Instrumental]'), 'soft piano');
});

test('the clear vocal line is not added twice', () => {
  const once = clearVocalStyle('pop', 'la la');
  assert.equal(clearVocalStyle(once, 'la la'), once);
});

test('turbo ACE-Step keeps shift at 3 and the clearer prompt', () => {
  const params = [
    { parameter_name: 'selected_model', parameter_default: 'acestep-v15-xl-turbo', label: 'Model', parameter_has_default: true },
    { parameter_name: 'prompt', label: 'prompt', parameter_has_default: false, python_type: { type: 'str' } },
    { parameter_name: 'shift', label: 'shift', parameter_has_default: true, parameter_default: 1 },
    { parameter_name: 'lyrics', label: 'lyrics', parameter_has_default: false, python_type: { type: 'str' } }
  ];
  const args = buildV15Args(params, { style: 'pop', lyrics: 'hello coffee', duration: 30, lang: 'en' });
  assert.equal(args[0], 'acestep-v15-xl-turbo');
  assert.match(args[1], /clear lead vocal/);
  assert.equal(args[2], 3);
  assert.equal(args[3], 'hello coffee');
});
