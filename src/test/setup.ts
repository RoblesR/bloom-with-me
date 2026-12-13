import '@testing-library/jest-dom/vitest'
import 'fake-indexeddb/auto'
import { letterHold } from '../lib/wordloop/wordLoop'

// The app holds a finished letter on screen for 3 seconds before the next one. Most tests trace letters back to back, so they run with no hold;
// the tests for the hold itself turn it on (letterHold.ms = LETTER_HOLD_MS or the letterHoldMs option).
letterHold.ms = 0
