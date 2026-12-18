// Test-only accepted programs for the numeric VM. Not bundled with the game.
const excess = [
'i = 0','sum = 0','while i < n','sum = sum + max(0, data[i] - k)','i = i + 1','end','return sum'
]
const relay = [
'a = 0','b = 0','i = 0','while i < n','c = max(b, a + data[i])','a = b','b = c','i = i + 1','end','return b'
]
const horizon = [
't = 0','best = 0','i = 0','while i <= n','v = 0','if i < n','v = data[i]','end',
'start = i','while t > 0 and mem[t - 1] >= v','start = mem[n + t - 1]',
'best = max(best, (i - start) * mem[t - 1])','t = t - 1','end',
'mem[t] = v','mem[n + t] = start','t = t + 1','i = i + 1','end','return best'
]
const inverted = [
'i = n - 1','result = 0','while i >= 0','x = data[i]','while x > 0',
'result = result + mem[x]','x = x - (x & -x)','end','x = data[i] + 1',
'while x <= 4096','mem[x] = mem[x] + 1','x = x + (x & -x)','end',
'i = i - 1','end','return result'
]
module.exports=[excess,relay,horizon,inverted].map(program=>program.join('\n'))
