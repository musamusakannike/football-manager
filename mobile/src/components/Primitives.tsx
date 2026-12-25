import React, { useState, type ReactNode } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { triggerFeedback } from '@/lib/feedback';
import { useGameStore } from '@/store/gameStore';
import { useAppTheme } from '@/theme/tokens';

export function Panel({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useAppTheme();
  return (
    <View
      style={[
        styles.panel,
        {
          backgroundColor: theme.surface,
          borderColor: theme.border,
          borderBottomColor: theme.borderStrong,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function SectionBar({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
}) {
  const theme = useAppTheme();
  return (
    <View style={[styles.sectionBar, { borderBottomColor: theme.border }]}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.sectionTitle, { color: theme.foreground }]}>{title.toUpperCase()}</Text>
        {subtitle ? (
          <Text style={[styles.sectionSubtitle, { color: theme.muted }]}>{subtitle}</Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}

export type ButtonKind = 'primary' | 'secondary' | 'club' | 'danger' | 'quiet';

export function Button({
  label,
  onPress,
  kind = 'secondary',
  disabled = false,
  icon,
  style,
  fullWidth = false,
}: {
  label: string;
  onPress: () => void;
  kind?: ButtonKind;
  disabled?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
  fullWidth?: boolean;
}) {
  const theme = useAppTheme();
  const hapticsEnabled = useGameStore((s) => s.hapticsEnabled);

  const bg =
    kind === 'primary' || kind === 'club'
      ? theme.accent
      : kind === 'secondary'
        ? theme.secondary
        : kind === 'danger'
          ? theme.breakingRed
          : 'transparent';

  const lip =
    kind === 'primary' || kind === 'club'
      ? theme.accentLip
      : kind === 'secondary'
        ? theme.secondaryLip
        : kind === 'danger'
          ? '#991B1B'
          : 'transparent';

  const fg =
    kind === 'primary' || kind === 'club'
      ? theme.accentContrast
      : kind === 'secondary' || kind === 'danger'
        ? '#FFFFFF'
        : theme.foreground;

  const isBeveled = kind !== 'quiet';

  return (
    <Pressable
      disabled={disabled}
      onPress={() => {
        triggerFeedback('tap', hapticsEnabled);
        onPress();
      }}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: bg,
          opacity: disabled ? 0.45 : 1,
          borderWidth: kind === 'quiet' ? 1.5 : 1,
          borderColor: kind === 'quiet' ? theme.borderStrong : lip,
          borderBottomWidth: isBeveled ? (pressed ? 1 : 4) : 1.5,
          borderBottomColor: isBeveled ? lip : theme.borderStrong,
          transform: [{ translateY: isBeveled && pressed ? 2 : 0 }],
        },
        fullWidth && { width: '100%' },
        style,
      ]}
    >
      <Text style={[styles.buttonText, { color: fg }]} numberOfLines={1}>
        {label.toUpperCase()}
      </Text>
      {icon}
    </Pressable>
  );
}

export function SegmentedTabs<T extends string>({
  items,
  value,
  onChange,
  scrollable = false,
}: {
  items: ReadonlyArray<{ id: T; label: string; badge?: number }>;
  value: T;
  onChange: (id: T) => void;
  scrollable?: boolean;
}) {
  const theme = useAppTheme();
  const hapticsEnabled = useGameStore((s) => s.hapticsEnabled);

  const content = items.map((item) => {
    const active = item.id === value;
    return (
      <Pressable
        key={item.id}
        onPress={() => {
          triggerFeedback('tap', hapticsEnabled);
          onChange(item.id);
        }}
        style={[
          styles.segItem,
          !scrollable && { flex: 1 },
          active && {
            backgroundColor: theme.accent,
            borderColor: theme.accentLip,
            borderBottomWidth: 3,
          },
        ]}
      >
        <Text
          style={[
            styles.segLabel,
            {
              color: active ? theme.accentContrast : theme.muted,
              fontWeight: active ? '900' : '700',
            },
          ]}
          numberOfLines={1}
        >
          {item.label.toUpperCase()}
        </Text>
        {item.badge ? (
          <View style={[styles.badge, { backgroundColor: theme.breakingRed }]}>
            <Text style={[styles.badgeText, { color: '#FFFFFF' }]}>{item.badge}</Text>
          </View>
        ) : null}
      </Pressable>
    );
  });

  if (scrollable) {
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={[styles.segTrack, { backgroundColor: theme.surface, borderColor: theme.border }]}
        contentContainerStyle={styles.segScrollContent}
      >
        {content}
      </ScrollView>
    );
  }

  return (
    <View
      style={[
        styles.segTrack,
        styles.segRow,
        { backgroundColor: theme.surface, borderColor: theme.border },
      ]}
    >
      {content}
    </View>
  );
}

export function Choice<T extends string>({
  options,
  value,
  onChange,
  disabled = false,
}: {
  options: ReadonlyArray<{ id: T; label: string }>;
  value: T;
  onChange: (id: T) => void;
  disabled?: boolean;
}) {
  const theme = useAppTheme();
  const hapticsEnabled = useGameStore((s) => s.hapticsEnabled);

  return (
    <View style={[styles.choiceWrap, { backgroundColor: theme.surface2, borderColor: theme.border }]}>
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <Pressable
            key={opt.id}
            disabled={disabled}
            onPress={() => {
              triggerFeedback('tap', hapticsEnabled);
              onChange(opt.id);
            }}
            style={[
              styles.choiceBtn,
              active && {
                backgroundColor: theme.accent,
                borderBottomWidth: 3,
                borderBottomColor: theme.accentLip,
              },
              disabled && { opacity: 0.5 },
            ]}
          >
            <Text
              style={[
                styles.choiceLabel,
                {
                  color: active ? theme.accentContrast : theme.foreground,
                  fontWeight: active ? '900' : '700',
                },
              ]}
              numberOfLines={1}
            >
              {opt.label.toUpperCase()}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function HairlineMeter({
  value,
  max = 100,
  tone = 'plain',
}: {
  value: number;
  max?: number;
  tone?: 'plain' | 'auto';
}) {
  const theme = useAppTheme();
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const fill =
    tone === 'auto'
      ? pct >= 70
        ? theme.good
        : pct >= 45
          ? theme.warning
          : theme.danger
      : theme.accent;

  return (
    <View style={[styles.meterTrack, { backgroundColor: theme.surface2 }]}>
      <View style={[styles.meterFill, { width: `${pct}%`, backgroundColor: fill }]} />
    </View>
  );
}

export function FormStrip({ form }: { form: ReadonlyArray<'W' | 'D' | 'L'> }) {
  const theme = useAppTheme();
  if (!form.length) return <Text style={{ color: theme.muted, fontSize: 12 }}>–</Text>;
  return (
    <View style={{ flexDirection: 'row', gap: 3 }}>
      {form.slice(-5).map((r, idx) => {
        const bg = r === 'W' ? theme.good : r === 'D' ? theme.warning : theme.danger;
        return (
          <View key={idx} style={[styles.formPill, { backgroundColor: bg }]}>
            <Text style={[styles.formText, { color: theme.onStatus }]}>{r}</Text>
          </View>
        );
      })}
    </View>
  );
}

export function More({
  label,
  note,
  defaultOpen = false,
  children,
}: {
  label: string;
  note?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const theme = useAppTheme();

  return (
    <View>
      <Pressable onPress={() => setOpen((o) => !o)} style={styles.moreHeader}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.moreLabel, { color: theme.foreground }]}>{label}</Text>
          {note ? <Text style={[styles.moreNote, { color: theme.muted }]}>{note}</Text> : null}
        </View>
        <Ionicons
          name={open ? 'chevron-up' : 'chevron-down'}
          size={18}
          color={theme.muted}
        />
      </Pressable>
      {open ? <View style={{ paddingTop: 8 }}>{children}</View> : null}
    </View>
  );
}

export function PickerButton<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ id: T; label: string; subtitle?: string }>;
  onChange: (id: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const theme = useAppTheme();
  const current = options.find((o) => o.id === value);

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={[
          styles.pickerBtn,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View style={{ flex: 1 }}>
          <Text style={[styles.pickerCaption, { color: theme.muted }]}>{label}</Text>
          <Text style={[styles.pickerVal, { color: theme.foreground }]} numberOfLines={1}>
            {current?.label ?? String(value)}
          </Text>
        </View>
        <Ionicons name="chevron-down" size={16} color={theme.muted} />
      </Pressable>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setOpen(false)}>
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[styles.modalSheet, { backgroundColor: theme.surface }]}
          >
            <View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
              <Text style={[styles.modalTitle, { color: theme.foreground }]}>{label}</Text>
              <Pressable onPress={() => setOpen(false)} hitSlop={10}>
                <Ionicons name="close" size={22} color={theme.muted} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 420 }}>
              {options.map((opt) => {
                const selected = opt.id === value;
                return (
                  <Pressable
                    key={String(opt.id)}
                    onPress={() => {
                      onChange(opt.id);
                      setOpen(false);
                    }}
                    style={[
                      styles.pickerRow,
                      { borderBottomColor: theme.border },
                      selected && { backgroundColor: theme.surface2 },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.pickerRowLabel,
                          { color: theme.foreground, fontWeight: selected ? '700' : '500' },
                        ]}
                      >
                        {opt.label}
                      </Text>
                      {opt.subtitle ? (
                        <Text style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>
                          {opt.subtitle}
                        </Text>
                      ) : null}
                    </View>
                    {selected ? (
                      <Ionicons name="checkmark" size={18} color={theme.foreground} />
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

export function ToastBanner() {
  const toast = useGameStore((s) => s.toast);
  const setToast = useGameStore((s) => s.setToast);
  const theme = useAppTheme();

  React.useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast, setToast]);

  if (!toast) return null;

  return (
    <View pointerEvents="box-none" style={styles.toastWrap}>
      <Pressable
        onPress={() => setToast(null)}
        style={[styles.toastBox, { backgroundColor: theme.accent }]}
      >
        <Text style={[styles.toastText, { color: theme.accentContrast }]}>{toast}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderRadius: 16,
    borderWidth: 1.5,
    borderBottomWidth: 3,
    overflow: 'hidden',
  },
  sectionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  sectionSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  button: {
    minHeight: 46,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  buttonText: {
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  segTrack: {
    borderRadius: 12,
    borderWidth: 1.5,
    padding: 4,
  },
  segRow: {
    flexDirection: 'row',
    gap: 4,
  },
  segScrollContent: {
    flexDirection: 'row',
    gap: 4,
    paddingRight: 4,
  },
  segItem: {
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  segLabel: {
    fontSize: 12,
    letterSpacing: 0.5,
  },
  badge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '900',
  },
  choiceWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    padding: 4,
    borderRadius: 12,
    borderWidth: 1,
  },
  choiceBtn: {
    flexGrow: 1,
    minHeight: 40,
    paddingHorizontal: 10,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceLabel: {
    fontSize: 12,
    letterSpacing: 0.4,
  },
  meterTrack: {
    flex: 1,
    height: 7,
    borderRadius: 4,
    overflow: 'hidden',
  },
  meterFill: {
    height: '100%',
    borderRadius: 4,
  },
  formPill: {
    width: 20,
    height: 20,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formText: {
    fontSize: 10,
    fontWeight: '900',
  },
  moreHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    gap: 8,
  },
  moreLabel: {
    fontSize: 14,
    fontWeight: '800',
  },
  moreNote: {
    fontSize: 12,
    marginTop: 1,
  },
  pickerBtn: {
    minHeight: 48,
    borderRadius: 11,
    borderWidth: 1.5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  pickerCaption: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  pickerVal: {
    fontSize: 14,
    fontWeight: '800',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(5, 10, 22, 0.72)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 28,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  pickerRowLabel: {
    fontSize: 15,
  },
  toastWrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 92,
    alignItems: 'center',
    zIndex: 100,
  },
  toastBox: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    maxWidth: 420,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  toastText: {
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },
});
