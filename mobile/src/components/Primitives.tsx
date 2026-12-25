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
        { backgroundColor: theme.surface, borderColor: theme.border },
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
    <View style={styles.sectionBar}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.sectionTitle, { color: theme.foreground }]}>{title}</Text>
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
    kind === 'primary'
      ? theme.accent
      : kind === 'club'
        ? theme.clubInk
        : kind === 'danger'
          ? theme.danger
          : kind === 'quiet'
            ? 'transparent'
            : theme.surface2;

  const fg =
    kind === 'primary'
      ? theme.accentContrast
      : kind === 'club'
        ? theme.club
        : kind === 'danger'
          ? theme.onStatus
          : theme.foreground;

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
          opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
          borderWidth: kind === 'secondary' ? 1 : 0,
          borderColor: theme.border,
        },
        fullWidth && { width: '100%' },
        style,
      ]}
    >
      <Text style={[styles.buttonText, { color: fg }]} numberOfLines={1}>
        {label}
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
            backgroundColor: theme.surface,
            borderColor: theme.border,
          },
        ]}
      >
        <Text
          style={[
            styles.segLabel,
            { color: active ? theme.foreground : theme.muted, fontWeight: active ? '700' : '600' },
          ]}
          numberOfLines={1}
        >
          {item.label}
        </Text>
        {item.badge ? (
          <View style={[styles.badge, { backgroundColor: theme.danger }]}>
            <Text style={[styles.badgeText, { color: theme.onStatus }]}>{item.badge}</Text>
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
        style={[styles.segTrack, { backgroundColor: theme.surface2 }]}
        contentContainerStyle={styles.segScrollContent}
      >
        {content}
      </ScrollView>
    );
  }

  return (
    <View style={[styles.segTrack, styles.segRow, { backgroundColor: theme.surface2 }]}>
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
    <View style={[styles.choiceWrap, { backgroundColor: theme.surface2 }]}>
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
              active && { backgroundColor: theme.accent },
              disabled && { opacity: 0.5 },
            ]}
          >
            <Text
              style={[
                styles.choiceLabel,
                { color: active ? theme.accentContrast : theme.foreground },
              ]}
              numberOfLines={1}
            >
              {opt.label}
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
      : theme.foreground;

  return (
    <View style={[styles.meterTrack, { backgroundColor: theme.border }]}>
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
    borderRadius: 14,
    borderWidth: 1,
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
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  sectionSubtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  button: {
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  buttonText: {
    fontSize: 14,
    fontWeight: '700',
  },
  segTrack: {
    borderRadius: 10,
    padding: 3,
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
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  segLabel: {
    fontSize: 13,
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
    fontSize: 11,
    fontWeight: '800',
  },
  choiceWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    padding: 4,
    borderRadius: 10,
  },
  choiceBtn: {
    flexGrow: 1,
    minHeight: 38,
    paddingHorizontal: 10,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  meterTrack: {
    flex: 1,
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
  },
  meterFill: {
    height: '100%',
    borderRadius: 3,
  },
  formPill: {
    width: 18,
    height: 18,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formText: {
    fontSize: 10,
    fontWeight: '800',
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
    fontWeight: '700',
  },
  moreNote: {
    fontSize: 12,
    marginTop: 1,
  },
  pickerBtn: {
    minHeight: 46,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  pickerCaption: {
    fontSize: 11,
    fontWeight: '600',
  },
  pickerVal: {
    fontSize: 14,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(12,16,13,0.55)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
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
    fontWeight: '800',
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
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6,
  },
  toastText: {
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
});
