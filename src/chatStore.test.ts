import { describe, expect, it } from 'vitest';
import {
  appendDraftEmoji,
  clipChatName,
  isChatMessage,
  isFiniteTime,
  loadMessages,
  makeOutgoingMessage,
  mergeMessages,
  reactionText,
  saveMessages,
  type ChatMessage,
} from './chatStore';

function msg(partial: Partial<ChatMessage> & Pick<ChatMessage, 'id' | 'text'>): ChatMessage {
  return { name: 'Мама', at: 1_700_000_000_000, ...partial };
}

describe('чат', () => {
  it('режет имя и собирает исходящее сообщение', () => {
    expect(clipChatName(`  ${'а'.repeat(50)}`)).toHaveLength(40);
    const outgoing = makeOutgoingMessage('  Елена  ', 'привет');
    expect(outgoing.name).toBe('Елена');
    expect(outgoing.mine).toBe(true);
    expect(outgoing.text).toBe('привет');
  });

  it('не принимает битое время и пустой текст', () => {
    expect(isFiniteTime(0)).toBe(false);
    expect(isFiniteTime(Number.NaN)).toBe(false);
    expect(isChatMessage({ id: 'a', name: 'Мама', text: '  ', at: 1000 })).toBe(false);
    expect(isChatMessage(msg({ id: 'ok', text: 'да' }))).toBe(true);
  });

  it('сливает историю по id и оставляет свою метку', () => {
    const current = [msg({ id: '1', text: 'привет', at: 10, mine: true })];
    const incoming = [msg({ id: '1', text: 'привет', at: 10 }), msg({ id: '2', text: 'ответ', at: 11 })];
    const merged = mergeMessages(current, incoming);
    expect(merged).toHaveLength(2);
    expect(merged[0]?.mine).toBe(true);
    expect(merged[1]?.mine).toBe(false);
  });

  it('пишет и читает историю комнаты', () => {
    saveMessages('MamaChat-abc12', [msg({ id: '1', text: 'сохранить', at: 20 })]);
    expect(loadMessages('MamaChat-abc12')[0]?.text).toBe('сохранить');
    expect(loadMessages('MamaChat-other')).toEqual([]);
  });

  it('реакция и emoji в черновике', () => {
    expect(reactionText('👍')).toBe('реакция 👍');
    expect(appendDraftEmoji('ок', '😊')).toBe('ок😊');
  });
});
