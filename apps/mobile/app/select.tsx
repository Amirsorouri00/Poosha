// One photo with several clothes: the A1 detector suggests a box around each piece (phone, else laptop) and the user
// keeps, removes or draws boxes. Each box is cropped on this phone
// and goes to review, where it is cut out, can be completed where another piece hid it, and is read for type and colour.
import { useRef, useState, type ComponentRef } from 'react';
import { Alert, Image, PanResponder, Pressable, View, type LayoutChangeEvent } from 'react-native';
import { Text } from '../src/type';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { CATEGORIES, fa, type Category } from '@poosha/core';
import { tidyBoxes, type DetBox } from '@poosha/core/agents';
import { agentOutcome, runAgent } from '../src/agents';
import { pending, photoData } from '../src/intake';
import { Bar } from '../src/social';
import { C, Pill } from '../src/ui';

type Box = { x: number; y: number; w: number; h: number; category?: string; p?: number; also?: string[] }; // fractions of the photo
const COLORS = ['#e0457b', '#2e7dd7', '#e08a1e', '#2e9d5b', '#8a4fd8', '#444'];

export default function Select() {
  const [photo, setPhoto] = useState<{ uri: string; w: number; h: number } | null>(null);
  const [view, setView] = useState({ w: 1, h: 1 });
  const [boxes, setBoxes] = useState<Box[]>([]),
    [draft, setDraft] = useState<Box | null>(null),
    [busy, setBusy] = useState(false),
    [finding, setFinding] = useState<string | null>(null);
  const found = useRef<{ callId: string; boxes: Box[] } | null>(null);
  // A1: suggest boxes; the user's own boxes always win.
  const detect = async (uri: string) => {
    found.current = null;
    setFinding('در حال پیدا کردن لباس‌ها…');
    try {
      // threshold 0.2: tidyBoxes keeps a box below 0.28 only when several categories agree on it
      const r = await runAgent<{ boxes: DetBox[] }>('a1-detector', { image: await photoData(uri), thresh: 0.2 });
      const b = tidyBoxes(r.output.boxes).map(({ x, y, w, h, category, p, also }) => ({ x, y, w, h, category, p, also }));
      found.current = { callId: r.callId, boxes: b };
      setBoxes((prev) => (prev.length ? prev : b));
      setFinding(
        b.length
          ? `${fa(b.length)} لباس پیدا شد (${r.ranOn === 'phone' ? 'روی گوشی' : 'روی لپ‌تاپ'})؛ کادرها را بررسی کن.`
          : 'لباسی پیدا نشد؛ خودت دور هر لباس کادر بکش.',
      );
    } catch {
      setFinding(null); // no detector reachable: draw boxes by hand, as before
    }
  };
  const choose = async (camera: boolean) => {
    const perm = camera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return Alert.alert('دسترسی لازم است', 'از تنظیمات گوشی اجازه بده.');
    const r = camera
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    if (r.canceled) return;
    // A fresh, upright JPEG: library assets can be iCloud previews or carry a rotation the crop would not see.
    setBusy(true);
    try {
      const a = r.assets[0],
        ctx = ImageManipulator.manipulate(a.uri);
      if (Math.max(a.width, a.height) > 2000) ctx.resize(a.width >= a.height ? { width: 2000 } : { height: 2000 });
      const img = await (await ctx.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.92 });
      setPhoto({ uri: img.uri, w: img.width, h: img.height });
      setBoxes([]);
      void detect(img.uri);
    } catch (e) {
      Alert.alert('عکس باز نشد', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  // The photo is drawn "contain" inside the frame; touches are converted to photo fractions.
  const fit = photo ? Math.min(view.w / photo.w, view.h / photo.h) : 1;
  const dw = photo ? photo.w * fit : 0,
    dh = photo ? photo.h * fit : 0,
    ox = (view.w - dw) / 2,
    oy = (view.h - dh) / 2;
  const frac = (x: number, y: number) => ({
    x: Math.min(1, Math.max(0, (x - ox) / dw)),
    y: Math.min(1, Math.max(0, (y - oy) / dh)),
  });
  const start = useRef({ x: 0, y: 0 });
  // Touches in window coordinates minus the frame's own window position: locationX is relative to whatever view was hit.
  const frame = useRef<ComponentRef<typeof View>>(null),
    origin = useRef({ x: 0, y: 0 });
  const at = (e: { nativeEvent: { pageX: number; pageY: number } }) =>
    frac(e.nativeEvent.pageX - origin.current.x, e.nativeEvent.pageY - origin.current.y);
  const pan = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => {
      start.current = at(e);
      setDraft({ ...start.current, w: 0, h: 0 });
    },
    onPanResponderMove: (e) => {
      const p = at(e);
      const s0 = start.current;
      setDraft({ x: Math.min(s0.x, p.x), y: Math.min(s0.y, p.y), w: Math.abs(p.x - s0.x), h: Math.abs(p.y - s0.y) });
    },
    onPanResponderRelease: () => {
      setDraft((d) => {
        if (d && d.w > 0.05 && d.h > 0.05) setBoxes((b) => [...b, d].slice(0, 6));
        return null;
      });
    },
  });
  const go = async () => {
    if (!photo) return;
    setBusy(true);
    try {
      const uris: string[] = [];
      for (const b of boxes) {
        const ctx = ImageManipulator.manipulate(photo.uri);
        ctx.crop({
          originX: Math.round(b.x * photo.w),
          originY: Math.round(b.y * photo.h),
          width: Math.round(b.w * photo.w),
          height: Math.round(b.h * photo.h),
        });
        uris.push((await (await ctx.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.9 })).uri);
      }
      const f = found.current;
      if (f) {
        const same = f.boxes.length === boxes.length && f.boxes.every((b) => boxes.includes(b));
        void agentOutcome(f.callId, 'a1-detector', same ? 'kept' : 'edited', { boxes: f.boxes.length }, { boxes: boxes.length });
      }
      pending.uris = uris;
      pending.seeds = undefined;
      pending.hints = boxes.map((b) => (b.category && b.p ? { category: b.category, p: b.p, also: b.also } : undefined));
      pending.multi = true;
      router.replace('/review');
    } catch (e) {
      Alert.alert('برش انجام نشد', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const rect = (b: Box, i: number, dashed = false) => (
    <View
      key={i}
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: ox + b.x * dw,
        top: oy + b.y * dh,
        width: b.w * dw,
        height: b.h * dh,
        borderWidth: 2.5,
        borderStyle: dashed ? 'dashed' : 'solid',
        borderColor: COLORS[i % COLORS.length],
        borderRadius: 6,
      }}
    >
      {!dashed && (
        <View
          style={{
            position: 'absolute',
            top: -2,
            start: -2,
            backgroundColor: COLORS[i % COLORS.length],
            borderRadius: 6,
            paddingHorizontal: 6,
          }}
        >
          <Text style={{ color: '#fff', fontWeight: '700' }}>
            {fa(i + 1)}
            {b.category && CATEGORIES[b.category as Category] ? ' · ' + CATEGORIES[b.category as Category] : ''}
          </Text>
        </View>
      )}
    </View>
  );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <Bar title="چند لباس در یک عکس" />
      {!photo ? (
        <View style={{ padding: 20, gap: 12 }}>
          <Text style={{ textAlign: 'left', color: C.muted }}>
            عکسی که چند لباس در آن است انتخاب کن؛ بعد دور هر لباسی که می‌خواهی یک کادر بکش. فقط همان بخش‌ها بررسی می‌شوند.
          </Text>
          <Pill title={busy ? 'در حال باز کردن…' : 'انتخاب عکس'} disabled={busy} onPress={() => choose(false)} />
          <Pill kind="outline" title="دوربین" onPress={() => choose(true)} />
        </View>
      ) : (
        <>
          <Text style={{ textAlign: 'left', color: C.muted, paddingHorizontal: 16, paddingVertical: 6, fontSize: 12.5 }}>
            {finding ?? 'دور هر لباس انگشتت را بکش (تا ۶ کادر).'} برای حذف، روی شماره‌ی پایین بزن.
          </Text>
          <View
            ref={frame}
            style={{ flex: 1, marginHorizontal: 12, direction: 'ltr' }}
            onLayout={(e: LayoutChangeEvent) => {
              setView({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
              frame.current?.measureInWindow((x, y) => {
                origin.current = { x, y };
              });
            }}
            {...pan.panHandlers}
          >
            {/* Drawn only once the frame is measured: iOS decodes at the first size it is given, and a 1-pixel first frame stays blurry. */}
            {view.w > 10 && (
              <Image
                key={`${Math.round(dw)}x${Math.round(dh)}`}
                pointerEvents="none"
                resizeMode="stretch"
                source={{ uri: photo.uri }}
                style={{ position: 'absolute', left: ox, top: oy, width: dw, height: dh }}
              />
            )}
            {boxes.map((b, i) => rect(b, i))}
            {draft && rect(draft, boxes.length, true)}
          </View>
          <View style={{ padding: 12, gap: 8 }}>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              {boxes.map((_, i) => (
                <Pressable
                  key={i}
                  accessibilityLabel={`حذف کادر ${fa(i + 1)}`}
                  onPress={() => setBoxes((b) => b.filter((_, j) => j !== i))}
                  style={{
                    backgroundColor: COLORS[i % COLORS.length],
                    borderRadius: 99,
                    paddingHorizontal: 12,
                    paddingVertical: 5,
                  }}
                >
                  <Text style={{ color: '#fff' }}>{fa(i + 1)} ✕</Text>
                </Pressable>
              ))}
            </View>
            <Pill
              title={busy ? 'در حال برش…' : boxes.length ? `بررسی ${fa(boxes.length)} لباس` : 'دور یک لباس کادر بکش'}
              disabled={!boxes.length || busy}
              onPress={go}
            />
            <Pill small kind="outline" title="عکس دیگر" onPress={() => setPhoto(null)} />
          </View>
        </>
      )}
    </SafeAreaView>
  );
}
