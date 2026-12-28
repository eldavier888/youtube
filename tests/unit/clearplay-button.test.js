const fs = require('fs');
const path = require('path');
const vm = require('vm');

const PLAYER = fs.readFileSync(path.join(__dirname, '../../js&css/web-accessible/www.youtube.com/player.js'), 'utf8').replace(/\r\n/g, '\n');
const START = PLAYER.indexOf('ImprovedTube.clearplayLink = function');
const CODE = PLAYER.slice(START, PLAYER.indexOf('/*---', START));

function harness(href, {storage = {}, time = 0, isLive = false} = {}) {
	const node = () => ({setAttributeNS() {}, appendChild() {}});
	const context = {
		URL,
		location: {href, assign: jest.fn()},
		document: {createElementNS: node},
		ImprovedTube: {
			storage,
			elements: {player: {getCurrentTime: () => time, getVideoData: () => ({isLive}), pauseVideo: jest.fn()}},
			createPlayerButton: jest.fn()
		}
	};
	vm.createContext(context);
	vm.runInContext(CODE, context);
	return context;
}

describe('open in ClearPlay button', () => {
	const link = (href, options) => harness(href, options).ImprovedTube.clearplayLink();

	test('sends the video and its position', () => {
		expect(link('https://www.youtube.com/watch?v=aqz-KE-bpKQ&list=PLx', {time: 70.9})).toBe('clearplay://youtube?v=aqz-KE-bpKQ&t=70');
		expect(link('https://www.youtube.com/shorts/aqz-KE-bpKQ')).toBe('clearplay://youtube?v=aqz-KE-bpKQ');
	});

	test('sends no position for a live stream', () => {
		expect(link('https://www.youtube.com/watch?v=aqz-KE-bpKQ', {time: 9000, isLive: true})).toBe('clearplay://youtube?v=aqz-KE-bpKQ');
	});

	test('sends nothing without a valid video id', () => {
		expect(link('https://www.youtube.com/')).toBeNull();
		expect(link('https://www.youtube.com/watch?v=bad"id')).toBeNull();
	});

	test('a click pauses here and opens the link', () => {
		const context = harness('https://www.youtube.com/watch?v=aqz-KE-bpKQ', {time: 5});
		context.ImprovedTube.playerClearplayButton();
		context.ImprovedTube.createPlayerButton.mock.calls[0][0].onclick();
		expect(context.ImprovedTube.elements.player.pauseVideo).toHaveBeenCalled();
		expect(context.location.assign).toHaveBeenCalledWith('clearplay://youtube?v=aqz-KE-bpKQ&t=5');
	});

	test('no button when switched off', () => {
		const context = harness('https://www.youtube.com/watch?v=aqz-KE-bpKQ', {storage: {player_clearplay_button: false}});
		context.ImprovedTube.playerClearplayButton();
		expect(context.ImprovedTube.createPlayerButton).not.toHaveBeenCalled();
	});
});
