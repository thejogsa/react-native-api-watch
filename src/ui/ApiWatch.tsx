import { useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { isApiWatchEnabled } from '../core/store';
import { ApiWatchPanel } from './ApiWatchPanel';
import { useApiCalls } from './useApiCalls';

const TAP_SLOP = 4;
const ZONE_SIZE = 72;
const ZONE_BOTTOM = 48;
// Finger counts as "over the remove target" inside this box around it.
const ZONE_HIT_HEIGHT = 170;
const ZONE_HIT_HALF_WIDTH = 90;

/**
 * Draggable floating button with call/pending/error badges. Tap to open the inspector.
 * Drag it to the remove target at the bottom of the screen to delete the button
 * (it comes back the next time the app starts).
 * Mount once near the root of your app. Renders null when API Watch is disabled.
 */
export function ApiWatch() {
  const calls = useApiCalls();
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [overZone, setOverZone] = useState(false);
  const [removed, setRemoved] = useState(false);
  const pan = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;

  // PanResponder is created once, so it reads the window size through a ref.
  const { width, height } = useWindowDimensions();
  const size = useRef({ width, height });
  size.current = { width, height };

  const isOverZone = (x: number, y: number): boolean =>
    y > size.current.height - ZONE_HIT_HEIGHT &&
    Math.abs(x - size.current.width / 2) < ZONE_HIT_HALF_WIDTH;

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dx) > TAP_SLOP || Math.abs(g.dy) > TAP_SLOP,
      onPanResponderGrant: () => {
        pan.extractOffset();
      },
      onPanResponderMove: (_, g) => {
        pan.setValue({ x: g.dx, y: g.dy });
        if (Math.abs(g.dx) > TAP_SLOP || Math.abs(g.dy) > TAP_SLOP) setDragging(true);
        setOverZone(isOverZone(g.moveX, g.moveY));
      },
      onPanResponderRelease: (_, g) => {
        pan.flattenOffset();
        const moved = Math.abs(g.dx) > TAP_SLOP || Math.abs(g.dy) > TAP_SLOP;
        const remove = moved && isOverZone(g.moveX, g.moveY);
        setDragging(false);
        setOverZone(false);
        if (remove) {
          setRemoved(true);
        } else if (!moved) {
          setOpen(true);
        }
      },
      onPanResponderTerminate: () => {
        pan.flattenOffset();
        setDragging(false);
        setOverZone(false);
      },
    }),
  ).current;

  if (!isApiWatchEnabled()) return null;

  const pending = calls.filter((c) => c.status === 'pending').length;
  const errors = calls.filter((c) => c.status === 'error').length;

  return (
    <>
      {removed ? null : (
        <>
          {dragging ? (
            <View
              pointerEvents="none"
              style={[styles.zone, overZone && styles.zoneActive]}
            >
              <Text style={styles.zoneIcon}>✕</Text>
            </View>
          ) : null}
          <Animated.View
            style={[
              styles.fab,
              { transform: pan.getTranslateTransform() },
              overZone && styles.fabOverZone,
            ]}
            {...responder.panHandlers}
          >
            <Text style={styles.fabText}>API</Text>
            <Text style={styles.count}>{calls.length}</Text>
            <View style={styles.badges}>
              {pending > 0 ? (
                <View style={[styles.badge, styles.pending]}>
                  <Text style={styles.badgeText}>{pending}</Text>
                </View>
              ) : null}
              {errors > 0 ? (
                <View style={[styles.badge, styles.error]}>
                  <Text style={styles.badgeText}>{errors}</Text>
                </View>
              ) : null}
            </View>
          </Animated.View>
        </>
      )}
      <ApiWatchPanel visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 120,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#212121',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  fabOverZone: { opacity: 0.6 },
  fabText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  count: { color: '#bdbdbd', fontSize: 10 },
  badges: { position: 'absolute', top: -4, right: -4, flexDirection: 'row' },
  badge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    marginLeft: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pending: { backgroundColor: '#f9a825' },
  error: { backgroundColor: '#c62828' },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '700' },
  zone: {
    position: 'absolute',
    bottom: ZONE_BOTTOM,
    left: '50%',
    marginLeft: -ZONE_SIZE / 2,
    width: ZONE_SIZE,
    height: ZONE_SIZE,
    borderRadius: ZONE_SIZE / 2,
    backgroundColor: '#616161',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  zoneActive: {
    backgroundColor: '#c62828',
    transform: [{ scale: 1.2 }],
  },
  zoneIcon: { color: '#fff', fontSize: 28, fontWeight: '700' },
});
