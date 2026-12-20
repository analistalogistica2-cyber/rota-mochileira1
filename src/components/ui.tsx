import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { colors, fonts, radius, space } from './theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export const tap = () => {
  if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
};

// ───────────────────────── texto ─────────────────────────

type Weight = 'regular' | 'medium' | 'semibold' | 'bold' | 'sign' | 'signBlack' | 'signMedium';

export function Txt({
  weight = 'regular',
  size = 15,
  color = colors.ink,
  style,
  ...props
}: TextProps & { weight?: Weight; size?: number; color?: string }) {
  const isSign = weight.startsWith('sign');
  return (
    <Text
      {...props}
      style={[{ fontFamily: fonts[weight], fontSize: size, color, lineHeight: Math.round(size * (isSign ? 1.02 : 1.4)) }, style]}
    />
  );
}

/** Título de letreiro: grande, condensado, em caixa alta como placa de rodoviária. */
export function H1({ children, style, size = 44 }: { children: ReactNode; style?: StyleProp<TextStyle>; size?: number }) {
  return (
    <Txt weight="signBlack" size={size} style={[{ textTransform: 'uppercase', letterSpacing: 0.2 }, style]}>
      {children}
    </Txt>
  );
}

export function Title({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return (
    <Txt weight="bold" size={17} style={style}>
      {children}
    </Txt>
  );
}

export function Label({ children }: { children: ReactNode }) {
  return (
    <Txt weight="semibold" size={13} color={colors.inkSoft}>
      {children}
    </Txt>
  );
}

export function Muted({ children, style, numberOfLines }: { children: ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number }) {
  return (
    <Txt size={14} color={colors.muted} style={style} numberOfLines={numberOfLines}>
      {children}
    </Txt>
  );
}

// ───────────────────────── estrutura ─────────────────────────

export function Screen({ children, scroll = true, style }: { children: ReactNode; scroll?: boolean; style?: StyleProp<ViewStyle> }) {
  if (!scroll) return <View style={[styles.screen, style]}>{children}</View>;
  return (
    <ScrollView
      style={styles.screenBg}
      contentContainerStyle={[styles.screen, style]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}>
      {children}
    </ScrollView>
  );
}

/** Painel simples com borda fina. Use pouco: o padrão são listas com divisórias. */
export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; tone?: string }) {
  if (onPress) {
    return (
      <Pressable
        onPress={() => {
          tap();
          onPress();
        }}
        style={({ pressed }) => [styles.card, pressed && { backgroundColor: colors.paperDeep }, style]}>
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: space.sm }, style]}>{children}</View>;
}

export function Divider({ dashed, style }: { dashed?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <View
      style={[
        dashed
          ? { borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: colors.line }
          : { height: StyleSheet.hairlineWidth, backgroundColor: colors.line },
        style,
      ]}
    />
  );
}

/** Cabeçalho de seção: texto de letreiro com régua fina. */
export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={{ marginTop: space.lg, gap: 6 }}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <Txt weight="sign" size={22} style={{ textTransform: 'uppercase', letterSpacing: 0.4 }}>
          {title}
        </Txt>
        {action && onAction && (
          <Pressable
            onPress={() => {
              tap();
              onAction();
            }}
            hitSlop={10}>
            <Txt weight="semibold" size={14} color={colors.ink} style={{ textDecorationLine: 'underline' }}>
              {action}
            </Txt>
          </Pressable>
        )}
      </Row>
      <View style={{ height: 2, backgroundColor: colors.ink }} />
    </View>
  );
}

// ───────────────────────── ações ─────────────────────────

type ButtonProps = {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
};

export function Button({ title, onPress, variant = 'primary', icon, loading, disabled, style, small }: ButtonProps) {
  const palette = {
    primary: { bg: colors.yellow, fg: colors.ink, border: colors.ink },
    secondary: { bg: colors.ink, fg: colors.paper, border: colors.ink },
    ghost: { bg: 'transparent', fg: colors.ink, border: colors.ink },
    danger: { bg: 'transparent', fg: colors.stamp, border: colors.stamp },
  }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [
        styles.button,
        { height: small ? 38 : 50, backgroundColor: palette.bg, borderColor: palette.border, opacity: disabled ? 0.4 : 1 },
        pressed && { transform: [{ translateY: 1 }], opacity: 0.85 },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={palette.fg} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={small ? 16 : 18} color={palette.fg} />}
          <Txt weight="bold" size={small ? 14 : 15.5} color={palette.fg}>
            {title}
          </Txt>
        </>
      )}
    </Pressable>
  );
}

export function IconButton({ icon, onPress, color = colors.inkSoft, label }: { icon: IconName; onPress: () => void; color?: string; label: string; filled?: boolean }) {
  return (
    <Pressable
      accessibilityLabel={label}
      hitSlop={10}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => ({ padding: 6, opacity: pressed ? 0.5 : 1 })}>
      <Ionicons name={icon} size={20} color={color} />
    </Pressable>
  );
}

// ───────────────────────── formulários ─────────────────────────

export function Field({ label, hint, containerStyle, ...props }: TextInputProps & { label: string; hint?: string; containerStyle?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ gap: 6 }, containerStyle]}>
      <Label>{label}</Label>
      <TextInput
        placeholderTextColor="#98A2B1"
        selectionColor={colors.ink}
        // limite padrão (o banco recusa textos maiores); telas com texto longo passam o seu
        maxLength={props.multiline ? 1000 : 120}
        {...props}
        style={[styles.input, props.multiline && { minHeight: 96, textAlignVertical: 'top', paddingTop: 12 }, props.editable === false && { opacity: 0.6 }, props.style]}
      />
      {hint ? <Muted style={{ fontSize: 12.5 }}>{hint}</Muted> : null}
    </View>
  );
}

export function Chip({ label, selected, onPress, icon }: { label: string; selected?: boolean; onPress?: () => void; icon?: IconName }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress?.();
      }}
      style={({ pressed }) => [styles.chip, selected && styles.chipSelected, pressed && { opacity: 0.7 }]}>
      {icon && <Ionicons name={icon} size={15} color={selected ? colors.paper : colors.ink} />}
      <Txt weight="semibold" size={14} color={selected ? colors.paper : colors.ink}>
        {label}
      </Txt>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  return <View style={styles.chipRow}>{children}</View>;
}

/** Abas da passagem: texto com sublinhado amarelo grosso na ativa. Com `scroll`, rolam para o lado. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  scroll,
}: {
  value: T;
  options: { value: T; label: string; icon?: IconName }[];
  onChange: (v: T) => void;
  scroll?: boolean;
}) {
  const items = options.map((o) => {
    const active = value === o.value;
    return (
      <Pressable
        key={o.value}
        onPress={() => {
          tap();
          onChange(o.value);
        }}
        style={scroll ? styles.tabScroll : styles.tab}>
        <Txt weight={active ? 'bold' : 'medium'} size={15} color={active ? colors.ink : colors.muted}>
          {o.label}
        </Txt>
        <View style={[styles.tabBar, active && { backgroundColor: colors.yellow }]} />
      </Pressable>
    );
  });
  if (!scroll) return <View style={styles.tabs}>{items}</View>;
  return (
    <View style={styles.tabs}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingRight: 8 }}>
        {items}
      </ScrollView>
    </View>
  );
}

// ───────────────────────── visuais ─────────────────────────

/** Tela vazia: texto direto e uma ação. Sem ilustração genérica. */
export function Empty({ title, text, children }: { icon?: IconName; title: string; text?: string; children?: ReactNode }) {
  return (
    <View style={styles.empty}>
      <Txt weight="bold" size={17}>
        {title}
      </Txt>
      {text ? <Muted style={{ lineHeight: 21 }}>{text}</Muted> : null}
      {children ? <View style={{ marginTop: 8, alignSelf: 'stretch' }}>{children}</View> : null}
    </View>
  );
}

export function Progress({ value, height = 6 }: { value: number; height?: number }) {
  const pct = Math.max(0, Math.min(1, value));
  const over = value > 1;
  return (
    <View style={{ height, backgroundColor: colors.paperDeep, borderWidth: 1, borderColor: over ? colors.stamp : colors.ink }}>
      <View style={{ width: `${pct * 100}%`, height: '100%', backgroundColor: over ? colors.stamp : colors.yellow }} />
    </View>
  );
}

export function initials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || '?'
  );
}

/** Iniciais num círculo de tinta. O "você" ganha o amarelo. */
export function Avatar({ name, size = 34, me }: { name: string; size?: number; me?: boolean; ring?: boolean }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 1.5,
        borderColor: colors.ink,
        backgroundColor: me ? colors.yellow : colors.paper,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Txt weight="sign" size={size * 0.46} style={{ lineHeight: size * 0.52 }}>
        {initials(name)}
      </Txt>
    </View>
  );
}

export function AvatarStack({ names, size = 26, max = 4 }: { names: string[]; size?: number; max?: number }) {
  const shown = names.slice(0, max);
  const extra = names.length - shown.length;
  return (
    <View style={{ flexDirection: 'row' }}>
      {shown.map((n, i) => (
        <View key={`${n}-${i}`} style={{ marginLeft: i === 0 ? 0 : -size * 0.28 }}>
          <Avatar name={n} size={size} />
        </View>
      ))}
      {extra > 0 && (
        <View style={{ marginLeft: 6, justifyContent: 'center' }}>
          <Txt weight="semibold" size={13} color={colors.inkSoft}>
            +{extra}
          </Txt>
        </View>
      )}
    </View>
  );
}

/** Carimbo: texto com borda dupla, levemente torto, como carimbo de passaporte. */
export function Stamp({ text, color = colors.stamp, rotate = -4 }: { text: string; color?: string; rotate?: number }) {
  return (
    <View style={{ alignSelf: 'flex-start', transform: [{ rotate: `${rotate}deg` }], borderWidth: 2, borderColor: color, borderRadius: 3, padding: 2 }}>
      <View style={{ borderWidth: 1, borderColor: color, borderRadius: 2, paddingHorizontal: 7, paddingVertical: 1 }}>
        <Txt weight="sign" size={15} color={color} style={{ textTransform: 'uppercase', letterSpacing: 1 }}>
          {text}
        </Txt>
      </View>
    </View>
  );
}

/** Etiqueta discreta (sem caixa alta), para status pequenos. */
export function Badge({ text, color = colors.ink, bg = colors.paperDeep, icon }: { text: string; color?: string; bg?: string; icon?: IconName }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', backgroundColor: bg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.sm }}>
      {icon && <Ionicons name={icon} size={13} color={color} />}
      <Txt weight="semibold" size={12.5} color={color}>
        {text}
      </Txt>
    </View>
  );
}

/** Número grande de letreiro + rótulo. */
export function Figure({ value, label, color = colors.ink, size = 34 }: { value: string; label: string; color?: string; size?: number }) {
  return (
    <View style={{ gap: 2 }}>
      <Txt weight="signBlack" size={size} color={color}>
        {value}
      </Txt>
      <Txt weight="medium" size={13} color={colors.muted}>
        {label}
      </Txt>
    </View>
  );
}

export const styles = StyleSheet.create({
  screenBg: { flex: 1, backgroundColor: colors.paper },
  screen: { flexGrow: 1, backgroundColor: colors.paper, padding: space.lg, gap: space.md, paddingBottom: 110 },
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.md,
    padding: space.lg,
    gap: space.sm,
    borderWidth: 1,
    borderColor: colors.line,
  },
  button: {
    borderRadius: radius.md,
    borderWidth: 1.5,
    paddingHorizontal: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  input: {
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.ink,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: 12,
    fontSize: 16,
    fontFamily: fonts.medium,
    color: colors.ink,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.paper,
  },
  chipSelected: { backgroundColor: colors.ink },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.line },
  tab: { flex: 1, alignItems: 'center', paddingTop: 10, gap: 8 },
  tabScroll: { flexGrow: 0, flexShrink: 0, alignItems: 'center', paddingTop: 10, paddingHorizontal: 12, gap: 8 },
  tabBar: { height: 4, alignSelf: 'stretch', backgroundColor: 'transparent' },
  empty: { gap: 6, paddingVertical: 28, paddingHorizontal: 4 },
});
