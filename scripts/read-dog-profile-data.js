const fs = require('fs');
const vm = require('vm');
const source = fs.readFileSync('dog-profile.html', 'utf8');
const match = source.match(/const dogsData = (\{[\s\S]*?\n        \});/);
if (!match) throw new Error('Dog profile data not found');
const data = vm.runInNewContext(`(${match[1]})`, Object.create(null), { timeout: 1000 });
const result = Object.fromEntries(Object.entries(data).map(([id, dog]) => [id, {
    name: dog.name,
    breed: dog.breed,
    born: dog.born,
    sex: dog.sex,
    training: dog.training || '',
    description: dog.description
}]));
if (Object.keys(result).length !== 12) throw new Error('Expected 12 dog profiles');
process.stdout.write(JSON.stringify(result));
