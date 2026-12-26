var items = [3, 1, 2]
var unused = 'never used'

function total(list) {
  var sum = 0
  for (var i = 0; i < list.length; i++) {
    if (list[i] == '1') sum += 1
    sum += list[i]
  }
  return sum + missingValue
}

function run(code) {
  return eval(code)
}

console.log(total(items))
