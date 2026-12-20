import { router } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { Button, Empty, Field, Muted, Screen, Segmented } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { useData } from '@/store/data';

export default function LoginScreen() {
  const savedName = useData((s) => s.myName);
  const [mode, setMode] = useState<'entrar' | 'criar'>('entrar');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState(savedName);
  const [loading, setLoading] = useState(false);

  const client = supabase;
  if (!client) {
    return (
      <Screen>
        <Empty
          icon="construct-outline"
          title="Supabase não configurado"
          text="Crie o arquivo .env com EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY e reinicie o app. Até lá, tudo fica salvo só no celular."
        />
      </Screen>
    );
  }

  const submit = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return Alert.alert('Confira o e-mail', 'Digite um e-mail válido.');
    }
    if (mode === 'criar' && (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password))) {
      return Alert.alert('Senha fraca', 'Use pelo menos 8 caracteres, com letras e números.');
    }
    if (mode === 'entrar' && password.length < 6) {
      return Alert.alert('Confira a senha', 'Digite a sua senha.');
    }
    setLoading(true);
    try {
      if (mode === 'entrar') {
        const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        router.back();
      } else {
        const { data, error } = await client.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { name: name.trim() } },
        });
        if (error) throw error;
        if (name.trim()) useData.getState().setMyName(name.trim());
        if (!data.session) {
          Alert.alert('Confirme seu e-mail', 'Mandamos um link de confirmação. Depois de confirmar, volte aqui e entre.');
          setMode('entrar');
        } else {
          router.back();
        }
      }
    } catch (e) {
      Alert.alert('Não deu certo', friendlyAuthError(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen>
      <Segmented
        value={mode}
        onChange={setMode}
        options={[
          { value: 'entrar', label: 'Já tenho conta' },
          { value: 'criar', label: 'Criar conta' },
        ]}
      />
      {mode === 'criar' && <Field label="Seu nome" value={name} onChangeText={setName} placeholder="Como a galera te chama" />}
      <Field label="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <Field
        label="Senha"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
        autoComplete={mode === 'criar' ? 'new-password' : 'password'}
        textContentType={mode === 'criar' ? 'newPassword' : 'password'}
      />
      {mode === 'criar' && <Muted>Mínimo de 8 caracteres, com letras e números.</Muted>}
      <Button title={mode === 'entrar' ? 'Entrar' : 'Criar conta'} icon="log-in" loading={loading} onPress={submit} />
      <Muted>As viagens que você já criou neste celular vão junto para a sua conta.</Muted>
    </Screen>
  );
}

/** Mensagens do Supabase em português, sem dizer se o e-mail existe ou não. */
function friendlyAuthError(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  if (/invalid login credentials/i.test(msg)) return 'E-mail ou senha incorretos.';
  if (/email not confirmed/i.test(msg)) return 'Confirme seu e-mail pelo link que mandamos antes de entrar.';
  if (/rate limit|too many/i.test(msg)) return 'Muitas tentativas. Espere alguns minutos e tente de novo.';
  if (/pwned|leaked|compromised/i.test(msg)) return 'Essa senha apareceu em vazamentos de dados. Escolha outra.';
  if (/password/i.test(msg) && /(weak|short|least)/i.test(msg)) return 'Senha fraca. Use pelo menos 8 caracteres, com letras e números.';
  if (/already registered|already exists/i.test(msg)) return 'Não foi possível criar a conta com esse e-mail. Tente entrar.';
  if (/network|fetch/i.test(msg)) return 'Sem conexão. Confira a internet e tente de novo.';
  return msg;
}
