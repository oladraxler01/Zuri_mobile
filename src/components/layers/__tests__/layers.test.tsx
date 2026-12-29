import React from 'react';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { Layer, Row, StepBar } from '@/components/layers';
import { gridFor } from '@/components/layers/use-grid';
import { useSheet } from '@/components/layers/use-sheet';
import { Text } from '@/theme';

const mockRouter = { back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) };
jest.mock('expo-router', () => ({ get router() { return mockRouter; } }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));

beforeEach(() => jest.clearAllMocks());

describe('the grid', () => {
  it.each([
    [320, 'small', 4, false],
    [390, 'phone', 4, false],
    [768, 'tablet', 8, false],
    [1280, 'wide', 12, true],
  ])('%i wide is %s', (width, size, columns, wide) => {
    expect(gridFor(width)).toMatchObject({ size, columns, wide });
  });

  it('always leaves room to read on the smallest phone', () => {
    const g = gridFor(320);
    expect(320 - g.margin * 2).toBeGreaterThanOrEqual(288);
  });
});

describe('Layer', () => {
  it('goes back, or to a safe place when it was opened from a link', async () => {
    await render(<Layer leave="back" leaveTo="/lectures" title="Notes" />);
    await fireEvent.press(screen.getByLabelText('Go back'));
    expect(mockRouter.back).toHaveBeenCalled();
    await new Promise((r) => setTimeout(r, 450)); // a second tap straight after is ignored
    mockRouter.canGoBack.mockReturnValueOnce(false);
    await fireEvent.press(screen.getByLabelText('Go back'));
    expect(mockRouter.replace).toHaveBeenCalledWith('/lectures');
  });

  it('never cuts a long title or row short', async () => {
    const long = 'Introduction to the theory of computation and formal languages for second-year students';
    await render(
      <Layer title={long}>
        <Row title={long} hint="CSC 214" />
      </Layer>
    );
    for (const t of screen.getAllByText(long)) expect(t.props.numberOfLines).toBeUndefined();
  });

  it('keeps the main button on screen with the content', async () => {
    await render(
      <Layer tone="forest" footer={<Text>Next</Text>}>
        <Text>One idea</Text>
      </Layer>
    );
    expect(screen.getByText('One idea')).toBeTruthy();
    expect(screen.getByText('Next')).toBeTruthy();
  });

  it('says how far through you are', async () => {
    await render(<StepBar at={2} of={5} />);
    expect(screen.getByLabelText('2 of 5')).toBeTruthy();
  });
});

describe('useSheet', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('closes one sheet before opening the next (an iPhone refuses two at once)', async () => {
    const { result } = await renderHook(() => useSheet<'more' | 'delete'>());
    await act(async () => result.current[1]('more'));
    expect(result.current[0]).toBe('more');
    await act(async () => result.current[1]('delete'));
    expect(result.current[0]).toBeNull();
    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    expect(result.current[0]).toBe('delete');
  });

  it('stays closed when closed while switching', async () => {
    const { result } = await renderHook(() => useSheet<'more' | 'delete'>());
    await act(async () => result.current[1]('more'));
    await act(async () => result.current[1]('delete'));
    await act(async () => result.current[1](null));
    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    expect(result.current[0]).toBeNull();
  });
});
