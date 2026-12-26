const HOUR = 3600000
const INDIA_OFFSET = 5.5 * HOUR

// Store the full start time so a selection cannot roll over at midnight.
function availableSlots(now = Date.now()) {
  const midnight = Math.floor((now + INDIA_OFFSET) / (24 * HOUR)) * 24 * HOUR - INDIA_OFFSET
  return Array.from({ length: 15 }, (_, index) => {
    const hour = index + 7
    return { hour, start: midnight + hour * HOUR }
  }).filter(slot => slot.start > now)
}

function isValidSlot(slot, now = Date.now()) {
  return !!slot && availableSlots(now).some(s => s.start === slot.start && s.hour === slot.hour)
}

module.exports = { availableSlots, isValidSlot }
