import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { OptionCardGroup } from './OptionCardGroup';
import { SelectPillGroup } from './SelectPillGroup';

jest.mock('@/utils/haptics', () => ({ haptics: { tick: jest.fn(), tap: jest.fn() } }));

describe('SelectPillGroup', () => {
  it('toggles values in multiple mode', () => {
    const onChange = jest.fn();
    render(
      <SelectPillGroup
        multiple
        options={[
          { value: 'a', label: 'Alpha' },
          { value: 'b', label: 'Beta' },
        ]}
        value={['a']}
        onChange={onChange}
      />,
    );
    fireEvent.press(screen.getByText('Beta'));
    expect(onChange).toHaveBeenCalledWith(['a', 'b']);
    fireEvent.press(screen.getByText('Alpha'));
    expect(onChange).toHaveBeenCalledWith([]);
  });

  it('picks one value in single mode and uses radio roles', () => {
    const onChange = jest.fn();
    render(
      <SelectPillGroup options={[{ value: 'a', label: 'Alpha' }]} value={null} onChange={onChange} />,
    );
    fireEvent.press(screen.getByRole('radio'));
    expect(onChange).toHaveBeenCalledWith('a');
  });

  it('shows the inline field only while "Other" is selected', () => {
    const options = [{ value: 'other', label: 'Other' }];
    const other = { value: 'other', text: '', onTextChange: jest.fn(), placeholder: 'Describe' };
    const { rerender } = render(
      <SelectPillGroup multiple options={options} value={[]} onChange={() => {}} otherOption={other} />,
    );
    expect(screen.queryByPlaceholderText('Describe')).toBeNull();
    rerender(<SelectPillGroup multiple options={options} value={['other']} onChange={() => {}} otherOption={other} />);
    expect(screen.getByPlaceholderText('Describe')).toBeTruthy();
  });
});

describe('OptionCardGroup', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('advances 250ms after a pick when autoAdvance is on', () => {
    const onAdvance = jest.fn();
    render(
      <OptionCardGroup
        autoAdvance
        onAdvance={onAdvance}
        options={[{ value: 'a', label: 'Alpha' }]}
        value={null}
        onChange={() => {}}
      />,
    );
    fireEvent.press(screen.getByText('Alpha'));
    expect(onAdvance).not.toHaveBeenCalled();
    act(() => {
      jest.advanceTimersByTime(250);
    });
    expect(onAdvance).toHaveBeenCalledWith('a');
  });

  it('does not advance without autoAdvance', () => {
    const onAdvance = jest.fn();
    render(<OptionCardGroup onAdvance={onAdvance} options={[{ value: 'a', label: 'Alpha' }]} value={null} onChange={() => {}} />);
    fireEvent.press(screen.getByText('Alpha'));
    act(() => {
      jest.advanceTimersByTime(500);
    });
    expect(onAdvance).not.toHaveBeenCalled();
  });
});
