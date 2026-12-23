// Help assistant: ask how to use the system, in English or Khmer (approved design "6. Help
// assistant"). The server answers and keeps the daily limits; a question that fails goes back
// into the box, so it can be sent again and doesn't count.
import { ArrowUp, SquarePen, Sparkles } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, TextInput, View, type ScrollViewInstance } from 'react-native';
import Animated, { cancelAnimation, Easing, FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { ActionButton } from '@/components/app/action-button';
import { Glass, useGlass } from '@/components/app/glass';
import { GlassBackdrop } from '@/components/app/glass-backdrop';
import { KeyboardView } from '@/components/app/keyboard-view';
import { HeaderButton, ScreenHeader } from '@/components/app/screen-header';
import { Tap } from '@/components/app/tap';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { api, ApiError, type ChatMessage } from '@/lib/api';
import { QUESTIONS_PER_CHAT, savedChat, saveChat } from '@/lib/assistant';
import { ESPRESSO_TOP, useTone } from '@/lib/brand';
import { khmerFamily } from '@/lib/fonts';
import { useLang, useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';

export default function Assistant() {
  const { me } = useSession();
  return me ? <Chat userId={me.user.id} name={me.employee?.nickname || me.employee?.name || me.user.name} /> : null;
}

function Chat({ userId, name }: { userId: number; name: string }) {
  const t = useT();
  const lang = useLang();
  const tone = useTone();
  const glass = useGlass();
  const scroll = useRef<ScrollViewInstance>(null);
  const [messages, setMessages] = useState<ChatMessage[]>(() => savedChat(userId));
  const [waiting, setWaiting] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const asked = messages.length / 2; // only answered questions are kept, each with its answer
  const full = asked >= QUESTIONS_PER_CHAT;

  const ask = async (words: string) => {
    const question = words.trim();
    if (!question || waiting || full) return;
    setWaiting(question);
    setText('');
    setError(null);
    try {
      const { answer } = await api.askAssistant(question, messages);
      const next: ChatMessage[] = [...messages, { role: 'user', content: question }, { role: 'assistant', content: answer }];
      saveChat(userId, next); // also when the person has already left this screen
      setMessages(next);
    } catch (err) {
      setText(question);
      setError(err instanceof ApiError ? err.message : t('common.somethingWrong'));
    } finally {
      setWaiting(null);
    }
  };

  const startAgain = () => {
    saveChat(userId, []);
    setMessages([]);
    setText('');
    setError(null);
  };

  // The third is in Khmer in both languages, to show that Khmer questions work too.
  const suggestions = [t('assistant.askLeave'), t('assistant.askForgot'), t('assistant.askScan')].filter((s) => s !== waiting && !messages.some((m) => m.content === s));
  const empty = messages.length === 0 && !waiting;

  return (
    <View className="flex-1 bg-background">
      <GlassBackdrop />
      <SafeAreaView edges={['bottom']} className="flex-1">
        <KeyboardView>
          <ScrollView
            ref={scroll}
            className="flex-1"
            contentContainerClassName="pb-4"
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            // The newest message is always in view, except on the welcome page.
            onContentSizeChange={() => {
              if (!empty) scroll.current?.scrollToEnd({ animated: true });
            }}>
            <ScreenHeader
              title={t('assistant.title')}
              subtitle={t('assistant.count', { n: asked, max: QUESTIONS_PER_CHAT })}
              right={
                messages.length > 0 && !waiting ? (
                  <HeaderButton
                    label={t('assistant.newChat')}
                    onPress={startAgain}
                    icon={<Icon as={SquarePen} size={18} className="text-foreground" />}
                    style={{ backgroundColor: glass.fill, borderColor: glass.border }}
                  />
                ) : undefined
              }
            />
            <View className="gap-3 px-4">
              {empty && <Welcome name={name} />}
              {messages.map((message, i) => (
                <Bubble key={i} message={message} />
              ))}
              {waiting && (
                <>
                  <Bubble message={{ role: 'user', content: waiting }} />
                  <Thinking />
                </>
              )}
              {!waiting && !full && suggestions.length > 0 && (
                <View className="items-start gap-2 pt-1">
                  {suggestions.map((s) => (
                    <Tap key={s} onPress={() => void ask(s)}>
                      <Glass radius={22} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 8 }}>
                        <Text className="text-[15px] font-medium text-foreground">{s}</Text>
                      </Glass>
                    </Tap>
                  ))}
                </View>
              )}
            </View>
          </ScrollView>

          <View className="gap-2 px-3.5 pb-3 pt-2">
            {error && (
              <View accessibilityRole="alert" className="rounded-2xl bg-card px-4 py-2.5">
                <Text className="text-sm text-destructive">{error}</Text>
              </View>
            )}
            {full ? (
              <>
                <Text className="px-3 text-center text-sm text-foreground">{t('assistant.full', { n: QUESTIONS_PER_CHAT })}</Text>
                <ActionButton text={t('assistant.newChat')} icon={SquarePen} onPress={startAgain} />
              </>
            ) : (
              <Glass radius={29} style={{ height: 58, flexDirection: 'row', alignItems: 'center', paddingLeft: 20, paddingRight: 7 }}>
                <TextInput
                  value={text}
                  onChangeText={setText}
                  placeholder={t('assistant.placeholder')}
                  placeholderTextColor={glass.muted}
                  accessibilityLabel={t('assistant.question')}
                  maxLength={1000}
                  returnKeyType="send"
                  submitBehavior="submit"
                  onSubmitEditing={() => void ask(text)}
                  selectionColor={tone.accent}
                  className="h-full min-w-0 flex-1 text-base text-foreground"
                  style={[{ outlineWidth: 0 }, lang === 'km' && { fontFamily: khmerFamily(undefined) }]}
                />
                <Tap onPress={() => void ask(text)} disabled={!text.trim() || !!waiting} accessibilityLabel={t('assistant.send')} scaleTo={0.9}>
                  <View className="size-11 items-center justify-center rounded-full bg-foreground" style={{ opacity: text.trim() && !waiting ? 1 : 0.35 }}>
                    <Icon as={ArrowUp} size={20} strokeWidth={2.2} className="text-background" />
                  </View>
                </Tap>
              </Glass>
            )}
          </View>
        </KeyboardView>
      </SafeAreaView>
    </View>
  );
}

function Welcome({ name }: { name: string }) {
  const t = useT();
  const glass = useGlass();
  const still = useReducedMotion();
  const lift = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    lift.set(withRepeat(withTiming(-6, { duration: 2000, easing: Easing.inOut(Easing.sin) }), -1, true));
    return () => cancelAnimation(lift);
  }, [still, lift]);
  const float = useAnimatedStyle(() => ({ transform: [{ translateY: lift.get() }] }));

  return (
    <View className="items-center px-3 pb-3 pt-7">
      <Animated.View style={[{ width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center', boxShadow: '0px 18px 40px rgba(212,163,90,0.45)' }, float]}>
        <Svg width={96} height={96} style={{ position: 'absolute' }}>
          <Defs>
            <RadialGradient id="assistant-orb" cx="32%" cy="28%" r="78%">
              <Stop offset="0" stopColor="#FFF3DC" />
              <Stop offset="0.55" stopColor="#D4A35A" />
              <Stop offset="1" stopColor="#8A5A2B" />
            </RadialGradient>
          </Defs>
          <Circle cx={48} cy={48} r={48} fill="url(#assistant-orb)" />
        </Svg>
        {/* In a View of its own: a bare icon ends up behind the ball in the browser. */}
        <View>
          <Icon as={Sparkles} size={40} strokeWidth={1.7} color={ESPRESSO_TOP} />
        </View>
      </Animated.View>
      <Text className="mt-5 text-center text-2xl font-bold leading-8 tracking-tight text-foreground">{t('assistant.hello', { name })}</Text>
      <Text className="text-center text-[15px]" style={{ color: glass.muted }}>
        {t('assistant.helloText')}
      </Text>
    </View>
  );
}

function Bubble({ message }: { message: ChatMessage }) {
  const mine = message.role === 'user';
  return (
    <Animated.View entering={FadeInDown.duration(260)} style={{ maxWidth: '86%', alignSelf: mine ? 'flex-end' : 'flex-start' }}>
      {mine ? (
        <View className="rounded-[22px] rounded-br-md bg-foreground px-4 py-3">
          <Text className="text-[15px] leading-6 text-background">{message.content}</Text>
        </View>
      ) : (
        <Glass radius={22} style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
          <Text className="text-[15px] leading-6 text-foreground" selectable>
            {message.content}
          </Text>
        </Glass>
      )}
    </Animated.View>
  );
}

function Thinking() {
  const t = useT();
  return (
    <View accessible accessibilityLiveRegion="polite" accessibilityLabel={t('assistant.thinking')} className="self-start">
      <Glass radius={22} style={{ paddingHorizontal: 18, paddingVertical: 16, flexDirection: 'row', gap: 6 }}>
        {[0, 180, 360].map((delay) => (
          <BouncingDot key={delay} delay={delay} />
        ))}
      </Glass>
    </View>
  );
}

function BouncingDot({ delay }: { delay: number }) {
  const glass = useGlass();
  const beat = useSharedValue(0);
  useEffect(() => {
    beat.set(withDelay(delay, withRepeat(withTiming(1, { duration: 450, easing: Easing.inOut(Easing.quad) }), -1, true)));
    return () => cancelAnimation(beat);
  }, [delay, beat]);
  const style = useAnimatedStyle(() => ({ opacity: 0.3 + beat.get() * 0.7, transform: [{ translateY: -3 * beat.get() }] }));
  return <Animated.View style={[{ width: 8, height: 8, borderRadius: 4, backgroundColor: glass.muted }, style]} />;
}
