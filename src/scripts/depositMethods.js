import 'dotenv/config'
import mongoose from 'mongoose'
import connectDB from '../config/db.js'
import PaymentMethod from '../models/PaymentMethod.js'

/*
 * Manage the deposit addresses users see on /dashboard/deposit (until there's an admin panel).
 *
 *   npm run deposit-methods -- list
 *   npm run deposit-methods -- add --name "ETH (Mainnet)" --network Ethereum --address 0x... [--currency ETH] [--min 0.01] [--note "text"]
 *   npm run deposit-methods -- hide <id>      (stop showing it; keeps history)
 *   npm run deposit-methods -- show <id>
 *   npm run deposit-methods -- remove <id>
 */
const NETWORKS = ['Ethereum', 'Base', 'Polygon', 'Arbitrum']
const [cmd, ...rest] = process.argv.slice(2)

const flag = (name) => {
  const i = rest.indexOf(`--${name}`)
  return i >= 0 ? rest[i + 1] : undefined
}

function printAll(items) {
  if (!items.length) return console.log('No deposit methods yet.')
  for (const m of items) {
    console.log(`${m.active ? '●' : '○'} ${m._id}  ${m.name} — ${m.network} ${m.currency} — min ${m.minDeposit}\n    ${m.address}${m.instructions ? `\n    note: ${m.instructions}` : ''}`)
  }
}

try {
  await connectDB()
  if (cmd === 'list' || !cmd) {
    printAll(await PaymentMethod.find().sort({ createdAt: 1 }))
  } else if (cmd === 'add') {
    const name = flag('name'), network = flag('network'), address = flag('address')
    const currency = (flag('currency') || 'ETH').toUpperCase()
    const minDeposit = Number(flag('min') ?? 0.01)
    if (!name || !network || !address) throw new Error('add needs --name, --network and --address')
    if (!NETWORKS.includes(network)) throw new Error(`--network must be one of: ${NETWORKS.join(', ')}`)
    if (!/^0x[a-fA-F0-9]{40}$/.test(address)) throw new Error('--address must be an EVM address: 0x followed by 40 hex characters')
    if (!Number.isFinite(minDeposit) || minDeposit < 0) throw new Error('--min must be a number ≥ 0')
    if (await PaymentMethod.findOne({ address: new RegExp(`^${address}$`, 'i'), network })) throw new Error('That address is already listed for this network')
    const m = await PaymentMethod.create({ name, network, currency, address, minDeposit, instructions: flag('note') || '' })
    console.log('Added:'); printAll([m])
  } else if (['hide', 'show', 'remove'].includes(cmd)) {
    const id = rest[0]
    if (!mongoose.isValidObjectId(id)) throw new Error(`${cmd} needs the method id (see: list)`)
    const m = cmd === 'remove' ? await PaymentMethod.findByIdAndDelete(id) : await PaymentMethod.findByIdAndUpdate(id, { active: cmd === 'show' }, { new: true })
    if (!m) throw new Error('No deposit method with that id')
    console.log(cmd === 'remove' ? `Removed ${m.name}` : `${m.name} is now ${m.active ? 'visible' : 'hidden'}`)
  } else {
    throw new Error('Unknown command. Use: list | add | hide <id> | show <id> | remove <id>')
  }
} catch (err) {
  console.error(err.message)
  process.exitCode = 1
} finally {
  await mongoose.disconnect()
}
