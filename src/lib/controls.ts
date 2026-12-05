import { useStore, triggerPrimary } from '../store';
import { sfx } from './audio';

export type ControlRole = 'white' | 'green' | 'red' | 'blue' | 'yellow' | 'joystick' | 'deck' | 'screen';

/**
 * What each physical control on the 3D cabinet does:
 *   WHITE  → primary action of the current chapter (start / play / next photo / open…)
 *   GREEN  → previous chapter        RED → next chapter
 *   BLUE   → sound on/off            YELLOW → open the menu
 *   JOYSTICK → next chapter
 */
export function pressControl(role: ControlRole) {
  const s = useStore.getState();
  switch (role) {
    case 'white':
    case 'deck':
    case 'screen':
      sfx('click');
      triggerPrimary();
      break;
    case 'green':
      s.prev();
      break;
    case 'red':
    case 'joystick':
      s.next();
      break;
    case 'blue':
      s.toggleSound();
      break;
    case 'yellow':
      sfx('click');
      s.setMenu(!s.menuOpen);
      break;
  }
}
