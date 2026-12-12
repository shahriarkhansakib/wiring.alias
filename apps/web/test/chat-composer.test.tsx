// @vitest-environment happy-dom
import { NextIntlClientProvider } from 'next-intl';
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import messages from '../messages/en.json';
import { ChatComposer } from '../src/components/chat-composer';

// Tell React this is a test environment, so `act` flushes effects and updates.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

type Props = Partial<Parameters<typeof ChatComposer>[0]>;

function mount(props: Props = {}) {
  const onSend = props.onSend ?? vi.fn();
  act(() => {
    root.render(
      <NextIntlClientProvider locale="en" timeZone="Asia/Dhaka" messages={messages}>
        <ChatComposer label="Message Alias" {...props} onSend={onSend} />
      </NextIntlClientProvider>,
    );
  });
  return onSend;
}

const field = () => container.querySelector('textarea') as HTMLTextAreaElement;
const sendButton = () => container.querySelector('button[type="submit"]') as HTMLButtonElement;

/** Types into the controlled textarea the way React notices: the native setter, then `input`. */
function type(text: string) {
  const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
  act(() => {
    setValue?.call(field(), text);
    field().dispatchEvent(new Event('input', { bubbles: true }));
  });
}

/** Presses Enter in the field; returns whether the browser's default (a new line) was stopped. */
async function pressEnter(init: KeyboardEventInit = {}): Promise<boolean> {
  const event = new KeyboardEvent('keydown', {
    key: 'Enter',
    bubbles: true,
    cancelable: true,
    ...init,
  });
  await act(async () => {
    field().dispatchEvent(event);
  });
  return event.defaultPrevented;
}

async function clickSend() {
  await act(async () => {
    sendButton().click();
  });
}

function ControlledHarness({
  onRegisterSet,
  onSend,
}: {
  onRegisterSet: (setter: (next: string) => void) => void;
  onSend: (text: string) => void;
}) {
  const [draft, setDraft] = useState('');
  onRegisterSet(setDraft);
  return (
    <NextIntlClientProvider locale="en" timeZone="Asia/Dhaka" messages={messages}>
      <ChatComposer label="Message Alias" value={draft} onValueChange={setDraft} onSend={onSend} />
    </NextIntlClientProvider>
  );
}

describe('ChatComposer', () => {
  describe('happy paths', () => {
    it('Send sends the trimmed text and clears the field', async () => {
      const onSend = mount();
      type('  Hello Alias  ');
      await clickSend();
      expect(onSend).toHaveBeenCalledExactlyOnceWith('Hello Alias');
      expect(field().value).toBe('');
    });

    it('Enter sends', async () => {
      const onSend = mount();
      type('Custom cakes');
      expect(await pressEnter()).toBe(true);
      expect(onSend).toHaveBeenCalledExactlyOnceWith('Custom cakes');
    });

    it('the field is named by the label, and Send by its text', () => {
      mount();
      const label = container.querySelector(`label[for="${field().id}"]`);
      expect(label?.textContent).toBe('Message Alias');
      expect(sendButton().textContent).toBe('Send');
    });
  });

  describe('edge cases', () => {
    it('Shift+Enter does not send and leaves the new line to the browser', async () => {
      const onSend = mount();
      type('Line one');
      expect(await pressEnter({ shiftKey: true })).toBe(false);
      expect(onSend).not.toHaveBeenCalled();
    });

    it('Enter while an IME is composing does not send', async () => {
      const onSend = mount();
      type('কেক');
      expect(await pressEnter({ isComposing: true })).toBe(false);
      expect(onSend).not.toHaveBeenCalled();
    });

    it('a message of only spaces and new lines cannot be sent', async () => {
      const onSend = mount();
      type('   \n  ');
      expect(sendButton().disabled).toBe(true);
      await pressEnter();
      expect(onSend).not.toHaveBeenCalled();
    });

    it('an empty field cannot be sent', () => {
      mount();
      expect(sendButton().disabled).toBe(true);
    });

    it('long, Bangla and emoji text is sent as typed', async () => {
      const onSend = mount();
      const text = `আমার কেকের দোকান 🎂 ${'a'.repeat(2000)}\nsecond line`;
      type(text);
      await clickSend();
      expect(onSend).toHaveBeenCalledExactlyOnceWith(text);
    });

    it('a second Enter while sending does not send twice', async () => {
      let finish: () => void = () => {};
      const onSend = mount({ onSend: vi.fn(() => new Promise<void>((done) => (finish = done))) });
      type('Once');
      await pressEnter();
      await pressEnter();
      expect(onSend).toHaveBeenCalledTimes(1);
      expect(sendButton().getAttribute('aria-busy')).toBe('true');
      await act(async () => finish());
      expect(field().value).toBe('');
    });

    it('a draft typed while the last message is sending is kept', async () => {
      let finish: () => void = () => {};
      mount({ onSend: vi.fn(() => new Promise<void>((done) => (finish = done))) });
      type('First message');
      await pressEnter();
      type('A new draft');
      await act(async () => finish());
      expect(field().value).toBe('A new draft');
    });

    it('starts from a defaultValue draft, which can be sent', async () => {
      const onSend = mount({ defaultValue: 'A saved draft' });
      expect(field().value).toBe('A saved draft');
      await clickSend();
      expect(onSend).toHaveBeenCalledExactlyOnceWith('A saved draft');
    });

    it('supports controlled value/onValueChange: syncs external prefill, calls onValueChange on input, and clears only on successful send', async () => {
      const sent: string[] = [];
      let setExternalValue: (next: string) => void = () => {};

      act(() => {
        root.render(
          <ControlledHarness
            onRegisterSet={(setter) => {
              setExternalValue = setter;
            }}
            onSend={(text) => {
              sent.push(text);
            }}
          />,
        );
      });
      expect(field().value).toBe('');

      act(() => setExternalValue('Could you share your website?'));
      expect(field().value).toBe('Could you share your website?');

      type('Could you share your website? Plus retail price.');
      expect(field().value).toBe('Could you share your website? Plus retail price.');

      await clickSend();
      expect(sent).toEqual(['Could you share your website? Plus retail price.']);
      expect(field().value).toBe('');
    });
  });

  describe('error cases', () => {
    it('when sending fails in controlled mode, preserves the draft via onValueChange not clearing', async () => {
      const onValueChange = vi.fn();
      const onSend = mount({
        value: 'Prefilled question',
        onValueChange,
        onSend: vi.fn().mockRejectedValue(new Error('offline')),
      });
      await clickSend();
      expect(onSend).toHaveBeenCalledOnce();
      expect(onValueChange).not.toHaveBeenCalledWith('');
      expect(field().value).toBe('Prefilled question');
    });
    it('when sending fails, the text stays so it can be sent again', async () => {
      const onSend = mount({ onSend: vi.fn().mockRejectedValue(new Error('offline')) });
      type('Please keep me');
      await clickSend();
      expect(onSend).toHaveBeenCalledOnce();
      expect(field().value).toBe('Please keep me');
      expect(sendButton().disabled).toBe(false);
    });

    it('disabled with a reason: nothing can be sent, and the reason describes both controls', async () => {
      const onSend = mount({ disabledReason: 'Take the conversation over to reply.' });
      expect(field().disabled).toBe(true);
      expect(sendButton().disabled).toBe(true);

      const reasonId = field().getAttribute('aria-describedby');
      expect(reasonId).toBeTruthy();
      expect(sendButton().getAttribute('aria-describedby')).toBe(reasonId);
      expect(document.getElementById(reasonId ?? '')?.textContent).toBe(
        'Take the conversation over to reply.',
      );
      await pressEnter();
      expect(onSend).not.toHaveBeenCalled();
    });
  });
});
