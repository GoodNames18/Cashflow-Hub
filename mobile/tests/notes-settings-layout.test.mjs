import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../../supabase/cfh-notes.mjs',import.meta.url),'utf8');
test('date switch lives only in grouped settings and every switch has a distinct feature icon',()=>{
 const main=source.slice(source.indexOf('function showNoteOptions(){'),source.indexOf('function makeInlineCheck'));
 const settings=source.slice(source.indexOf('function showNoteSettings(){'),source.indexOf('async function notePasswordHash'));
 assert.ok(!main.includes('Show date and time'));
 const keys=['numberFirst','permanentSpace','matchFirstName','showRightTotal','showDateTime','multiColorBackground','lockPinnedPositions','lockPinnedText'];
 let pos=0;for(const key of keys){const next=settings.indexOf("'"+key+"'",pos);assert.ok(next>pos,key);pos=next;}
 assert.ok(!settings.includes(",'check'"));
 for(const group of ['Input','Totals','Display','Protection'])assert.ok(settings.includes("group('"+group+"')"));
});
test('iOS backdrop and theme color are scoped to open editor and restored on exit',()=>{
 assert.match(source,/if\(!iosNotes\|\|\$\('cfhNotesEditor'\)\.hidden\)return/);
 assert.match(source,/theme\.content=noteThemeOriginal/);
 assert.equal((source.match(/restoreNoteSafeArea\(\);editorPanel\(\)/g)||[]).length,2);
 assert.match(source,/cfh-ios-note-open #cfhNotesPage\{visibility:hidden\}/);
});
test('iPhone standalone status bar permits edge-to-edge note paint and Android keeps previous viewport',()=>{
 const html=readFileSync(new URL('../../index.html',import.meta.url),'utf8');
 const build=readFileSync(new URL('../build.mjs',import.meta.url),'utf8');
 assert.match(html,/viewport-fit=cover/);
 assert.match(html,/name="apple-mobile-web-app-status-bar-style" content="black-translucent"/);
 assert.match(source,/cfh-ios-safe-area #cfhNotesEditorBox .cfh-note-editor-header\{padding-top:calc\(8px \+ env\(safe-area-inset-top/);
 assert.match(build,/replace\(', viewport-fit=cover',''\)/);
});
