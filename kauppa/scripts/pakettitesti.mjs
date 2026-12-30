// Tarkistaa kauppapaketin rakentamisen jälkeen: luvat, kohdetaso, ei testiosia eikä seurantaa, allekirjoitus.
import assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import { globSync, readFileSync } from 'node:fs';
const [m] = globSync('android/app/build/intermediates/merged_manifest/release/**/AndroidManifest.xml'); assert.ok(m, 'manifesti löytyi'); const x = readFileSync(m, 'utf8');
const perms = [...x.matchAll(/<uses-permission[^>]*android:name="([^"]+)"/g)].map(r => r[1]).sort(); console.log('luvat', perms.join(' '), '\nkohdetaso', x.match(/targetSdkVersion="(\d+)"/)?.[1]);
// Lapsisäännöt: ei mainostunnusta, sijaintia, puhelintietoja eikä laitteen tunnisteita
const OK = ['android.permission.INTERNET', 'android.permission.ACCESS_NETWORK_STATE', 'android.permission.CAMERA', 'android.permission.POST_NOTIFICATIONS', 'android.permission.RECEIVE_BOOT_COMPLETED', 'android.permission.WAKE_LOCK', 'android.permission.VIBRATE', 'com.google.android.c2dm.permission.RECEIVE', 'com.maunoapp.koira.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'];
assert.deepEqual(perms.filter(p => !OK.includes(p)), [], 'ylimääräinen lupa'); assert.ok(+x.match(/targetSdkVersion="(\d+)"/)[1] >= 36, 'kohdetaso'); assert.ok(!/debuggable="true"|TestNews/.test(x), 'testiosia mukana');
const deps = execFileSync('./gradlew', ['-q', '--no-daemon', ':app:dependencies', '--configuration', 'releaseRuntimeClasspath'], { cwd: 'android', encoding: 'utf8', maxBuffer: 1e8 }), bad = [...new Set(deps.match(/[\w.-]*(?:play-services-ads|firebase-analytics|play-services-measurement|crashlytics|mlkit|facebook)[\w.:-]*/g) || [])]; console.log('Googlen osat', [...new Set(deps.match(/com\.google\.(?:firebase|android\.gms):[\w-]+/g))].join(' '));
assert.deepEqual(bad, [], 'seurantaa tai mainoksia mukana');
const [aab] = globSync('android/app/build/outputs/bundle/release/*.aab'); assert.ok(aab, 'paketti löytyi'); const sig = execFileSync('jarsigner', ['-verify', aab], { encoding: 'utf8' }); console.log('allekirjoitus', /jar verified/.test(sig) ? 'kaupan avaimella' : 'PUUTTUU (avainta ei ole vielä tehty)');
if (process.env.VAADI_AVAIN) assert.ok(/jar verified/.test(sig));
