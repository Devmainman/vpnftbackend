import Transaction from '../models/Transaction.js'
import { round } from './http.js'

/** Records a balance movement for the wallet history. `balanceAfter` is the user's balance after it. */
export function record(userId, type, amount, { balanceAfter, description, ref = null, status = 'completed' } = {}) {
  return Transaction.create({
    user: userId, type, amount: round(amount), balanceAfter: balanceAfter != null ? round(balanceAfter) : undefined,
    description, ref, status,
  })
}
