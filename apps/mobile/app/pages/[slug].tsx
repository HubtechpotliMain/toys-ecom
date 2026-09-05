import { useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Button, Card, ErrorState, Field, LoadingState, Pressable, Text, colors, space, toast } from '@/core/ui';
import { Header, Screen } from '@/core/ui/Screen';
import { useCmsPage, useFaqs } from '@/features/account/hooks';
import { contentApi } from '@/features/account/api';
import { env } from '@/core/config/env';
import { errorMessage } from '@/core/api/errors';
import { htmlToPlainBlocks, htmlToPlainText } from '@/core/utils/html';

/** CMS pages rendered natively (plain-text blocks); FAQ and contact have dedicated layouts. */
export default function CmsPageRoute() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const s = String(slug ?? '');
  if (s === 'faq') return <FaqScreen />;
  if (s === 'contact') return <ContactScreen />;
  return <GenericPage slug={s} />;
}

function GenericPage({ slug }: { slug: string }) {
  const page = useCmsPage(slug);
  return (
    <Screen>
      <Header title={page.data?.title ?? 'Page'} />
      {page.isLoading ? (
        <LoadingState />
      ) : page.isError || !page.data ? (
        <ErrorState error={page.error} onRetry={() => void page.refetch()} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: space[4], gap: space[3] }}>
          {htmlToPlainBlocks(page.data.content ?? (page.data.blocks ?? []).map((b) => String(b.props?.['html'] ?? b.props?.['text'] ?? b.props?.['content'] ?? '')).join('\n')).map((block, i) => (
            <Text key={i} variant={block.heading ? 'headingSm' : 'bodyMd'} color={block.heading ? colors.text : colors.textSecondary}>
              {block.text}
            </Text>
          ))}
          <Button title="Open on website" variant="ghost" onPress={() => void Linking.openURL(`${env.webUrl}/pages/${slug}`)} />
        </ScrollView>
      )}
    </Screen>
  );
}

function FaqScreen() {
  const faqs = useFaqs();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Screen>
      <Header title="Help & FAQ" />
      {faqs.isLoading ? (
        <LoadingState />
      ) : faqs.isError ? (
        <ErrorState error={faqs.error} onRetry={() => void faqs.refetch()} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: space[4], gap: space[2] }}>
          {(faqs.data ?? []).map((f) => (
            <Pressable key={f.id} accessibilityRole="button" accessibilityState={{ expanded: open === f.id }} accessibilityLabel={f.question} onPress={() => setOpen((o) => (o === f.id ? null : f.id))}>
              <Card style={{ gap: space[2] }}>
                <Text variant="bodyMd" weight="semibold">
                  {f.question}
                </Text>
                {open === f.id ? (
                  <Text variant="bodySm" color={colors.textSecondary}>
                    {htmlToPlainText(f.answer)}
                  </Text>
                ) : null}
              </Card>
            </Pressable>
          ))}
        </ScrollView>
      )}
    </Screen>
  );
}

function ContactScreen() {
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' });
  const [busy, setBusy] = useState(false);
  const valid = form.name.trim().length >= 2 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email) && form.subject.trim().length >= 5 && form.message.trim().length >= 10;
  const submit = async () => {
    setBusy(true);
    try {
      await contentApi.contact({ ...form, email: form.email.trim().toLowerCase() });
      toast.success("Thanks! We'll get back to you within 24 hours.");
      setForm({ name: '', email: '', subject: '', message: '' });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen>
      <Header title="Contact us" />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[3] }} keyboardShouldPersistTaps="handled">
        <Field label="Name" value={form.name} onChangeText={(t) => setForm((f) => ({ ...f, name: t }))} autoComplete="name" />
        <Field label="Email" value={form.email} onChangeText={(t) => setForm((f) => ({ ...f, email: t }))} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
        <Field label="Subject" value={form.subject} onChangeText={(t) => setForm((f) => ({ ...f, subject: t }))} />
        <Field label="Message" value={form.message} onChangeText={(t) => setForm((f) => ({ ...f, message: t }))} multiline maxLength={5000} />
        <Button title="Send message" size="lg" fullWidth onPress={submit} loading={busy} disabled={!valid} />
        <View style={{ alignItems: 'center' }}>
          <Text variant="tiny" color={colors.textMuted}>
            Or email support@khilonajunction.com
          </Text>
        </View>
      </ScrollView>
    </Screen>
  );
}
