import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const transport=vi.hoisted(()=>vi.fn());
vi.mock('web-push',()=>({sendNotification:transport}));
import { pushConfiguration, sendPush } from './send';
const device={id:'test-device',endpoint:'https://web.push.apple.com/test',p256dh:'B'.repeat(87),auth:'A'.repeat(22),expires_at:null};
beforeEach(()=>{
  vi.clearAllMocks();vi.stubEnv('NEXT_PUBLIC_VAPID_PUBLIC_KEY','test-public-key');vi.stubEnv('VAPID_PRIVATE_KEY','test-private-key');vi.stubEnv('VAPID_SUBJECT','mailto:test@example.com');
  transport.mockResolvedValue({statusCode:201});
});
afterEach(()=>vi.unstubAllEnvs());
describe('encrypted push transport (mocked provider)',()=>{
  const ruleId='22222222-2222-4222-8222-222222222222';
  const task={kind:'task',name:'Finish Access Control\nhomework',dueDay:'2026-12-29',today:'2026-12-29',dueTime:'23:59',notes:'private'} as const;
  it('sends only a short title, accurate deadline and opaque link when opted in',async()=>{
    await sendPush(device,'task','tag',{ruleId,preview:task});
    expect(JSON.parse(transport.mock.calls[0][1])).toEqual({kind:'task',tag:'tag',ruleId,preview:{
      name:'Finish Access Control homework',detail:'Due tonight at 11:59 PM'}});
    await sendPush(device,'task','tag',{ruleId,preview:{...task,dueTime:null,dueDay:'2027-01-01'}});
    expect(JSON.parse(transport.mock.calls[1][1]).preview.detail).toBe('Due Jan 1, 2027');
    await sendPush(device,'task','tag',{ruleId,preview:{...task,dueDay:null,dueTime:null}});
    expect(JSON.parse(transport.mock.calls[2][1]).preview.detail).toBe('');
  });
  it('keeps generic, mismatched and test payloads free of personal text',async()=>{
    await sendPush(device,'task','tag',{ruleId,preview:null});
    await sendPush(device,'habit','tag',{ruleId,preview:task});
    await sendPush(device,'test','tag',{ruleId,preview:task});
    for(const call of transport.mock.calls) expect(JSON.parse(call[1])).not.toHaveProperty('preview');
    expect(JSON.parse(transport.mock.calls[2][1])).toEqual({kind:'test',tag:'tag'});
  });
  it('formats progress and preserves Just track without targets',async()=>{
    await sendPush(device,'habit','tag',{ruleId,preview:{kind:'habit',name:'Drink water',mode:'quantity',amount:5,target:8,unit:'glasses'}});
    expect(JSON.parse(transport.mock.calls[0][1]).preview).toEqual({name:'Drink water',detail:'5 of 8 glasses completed'});
    await sendPush(device,'habit','tag',{ruleId,preview:{kind:'habit',name:'🌱'.repeat(500),mode:'track'}});
    const text=JSON.parse(transport.mock.calls[1][1]).preview;
    expect(Array.from(text.name)).toHaveLength(96);
    expect(text.detail).toBe('Log your progress');
  });
  it('uses server-side VAPID and a generic payload without task content',async()=>{
    expect(await sendPush(device,'task','receipt-id')).toBe('accepted');
    expect(transport).toHaveBeenCalledWith(expect.objectContaining({endpoint:device.endpoint}),JSON.stringify({kind:'task',tag:'receipt-id'}),expect.objectContaining({TTL:300,timeout:8000,vapidDetails:{subject:'mailto:test@example.com',publicKey:'test-public-key',privateKey:'test-private-key'}}));
  });
  it('rejects arbitrary URLs before making a network call',async()=>{
    await expect(sendPush({...device,endpoint:'https://127.0.0.1/private'},'test','test')).rejects.toThrow(/provider/);expect(transport).not.toHaveBeenCalled();
  });
  it('maps provider expiry and transient failures without returning sensitive provider error details',async()=>{
    for(const statusCode of [404,410]){transport.mockRejectedValueOnce({statusCode,body:'private subscription details'});expect(await sendPush(device,'test','test')).toBe('expired');}
    transport.mockRejectedValueOnce({statusCode:503,body:'private subscription details'});expect(await sendPush(device,'test','test')).toBe('failed');
  });
  it('does not send with missing configuration or a known expired subscription',async()=>{
    expect(await sendPush({...device,expires_at:'2000-01-01T00:00:00Z'},'test','test')).toBe('expired');expect(transport).not.toHaveBeenCalled();
    vi.stubEnv('VAPID_PRIVATE_KEY','');expect(()=>pushConfiguration()).toThrow(/VAPID settings/);
  });
});
