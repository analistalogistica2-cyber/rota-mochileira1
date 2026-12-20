import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, StyleSheet, TextInput, View } from "react-native";

import { colors, radius } from "@/components/theme";
import {
  Avatar,
  Button,
  IconButton,
  Muted,
  Row,
  styles as ui,
  tap,
  Txt,
} from "@/components/ui";
import { isSupabaseConfigured } from "@/lib/supabase";
import { LOCAL_USER, type Member, type Trip } from "@/lib/types";
import {
  addMember,
  isTripOwner,
  removeMember,
  renameMember,
  useMembers,
} from "@/store/actions";
import { currentUserId, useStatus } from "@/store/status";

export function GrupoTab({ trip }: { trip: Trip }) {
  const members = useMembers(trip.id);
  const session = useStatus((s) => s.session);
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const uid = currentUserId();

  const add = () => {
    if (!name.trim()) return;
    tap();
    addMember(trip.id, name);
    setName("");
  };

  const isMe = (m: Member) =>
    m.user_id === LOCAL_USER || (uid != null && m.user_id === uid);
  const canEdit = (m: Member) => m.user_id == null || isMe(m);
  // quem tem conta só sai pelo dono da viagem (ou por conta própria, em "Sair da viagem")
  const owner = isTripOwner(trip);
  const canRemove = (m: Member) => !isMe(m) && (m.user_id == null || owner);

  const askRemove = (m: Member) =>
    Alert.alert(
      "Tirar do grupo?",
      m.user_id
        ? `${m.name} perde o acesso a esta viagem. Se o código de convite ainda estiver com essa pessoa, gere um código novo no painel da viagem.`
        : m.name,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Tirar",
          style: "destructive",
          onPress: () => {
            const r = removeMember(m);
            if (!r.ok) Alert.alert("Não dá para tirar", r.reason);
          },
        },
      ],
    );

  return (
    <View style={{ gap: 12 }}>
      <Row>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Nome de quem vai junto"
          placeholderTextColor="#98A2B1"
          onSubmitEditing={add}
          selectionColor={colors.ink}
          style={[ui.input, { flex: 1 }]}
        />
        <Pressable
          onPress={add}
          style={styles.add}
          accessibilityLabel="Adicionar pessoa"
        >
          <Ionicons name="person-add-outline" size={20} color={colors.ink} />
        </Pressable>
      </Row>
      <Muted style={{ fontSize: 13.5 }}>
        Quem não tem o app entra na divisão de gastos do mesmo jeito.
        {isSupabaseConfigured
          ? " Quem baixar entra com o código da passagem e assume o próprio nome."
          : ""}
      </Muted>

      <View style={{ borderTopWidth: 1.5, borderTopColor: colors.ink }}>
        {members.map((m) => (
          <Row key={m.id} style={styles.member}>
            <Avatar name={m.name} size={40} me={isMe(m)} />
            <View style={{ flex: 1, gap: 2 }}>
              {editing === m.id ? (
                <TextInput
                  autoFocus
                  value={editName}
                  onChangeText={setEditName}
                  onSubmitEditing={() => {
                    if (editName.trim()) renameMember(m, editName);
                    setEditing(null);
                  }}
                  onBlur={() => setEditing(null)}
                  style={[ui.input, { paddingVertical: 8 }]}
                />
              ) : (
                <Txt weight="bold" size={16}>
                  {m.name}
                  {isMe(m) ? (
                    <Txt size={14} color={colors.muted}>
                      {"  "}você
                    </Txt>
                  ) : null}
                </Txt>
              )}
              <Muted style={{ fontSize: 12.5 }}>
                {m.user_id ? "Usa o app" : "Sem o app, só na divisão de gastos"}
              </Muted>
            </View>
            {canEdit(m) && editing !== m.id && (
              <IconButton
                icon="pencil-outline"
                label="Mudar o nome"
                onPress={() => {
                  setEditName(m.name);
                  setEditing(m.id);
                }}
              />
            )}
            {canRemove(m) && (
              <IconButton
                icon="trash-outline"
                label="Tirar do grupo"
                color={colors.stamp}
                onPress={() => askRemove(m)}
              />
            )}
          </Row>
        ))}
      </View>

      {isSupabaseConfigured && !session && (
        <View style={styles.cta}>
          <Txt weight="bold" size={16}>
            Para a galera ver no celular deles
          </Txt>
          <Muted>
            Entre na sua conta. Aí o roteiro e os gastos aparecem para todo
            mundo que entrar com o código.
          </Muted>
          <Button
            title="Entrar ou criar conta"
            onPress={() => router.push("/login")}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  add: {
    width: 50,
    height: 50,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.yellow,
    alignItems: "center",
    justifyContent: "center",
  },
  member: {
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  cta: {
    gap: 8,
    padding: 16,
    borderWidth: 1.5,
    borderColor: colors.ink,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    marginTop: 6,
  },
});
