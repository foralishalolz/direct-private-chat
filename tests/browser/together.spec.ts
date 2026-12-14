import {test,expect} from '@playwright/test'
for(const path of ['/','/together/'])test('Styled signup without invitations at '+path,async({page})=>{
 const bad:string[]=[]
 page.on('response',r=>{if(r.request().resourceType()==='stylesheet'&&(!r.ok()||!r.headers()['content-type']?.includes('text/css')))bad.push(r.url())})
 await page.goto(path)
 await page.getByRole('tab',{name:'Create account'}).click()
 await expect(page.getByLabel('Username')).toBeVisible()
 await expect(page.getByLabel('Password',{exact:true})).toBeVisible()
 await expect(page.locator('form input')).toHaveCount(2)
 await expect(page.locator('.auth-submit')).toHaveCSS('color','rgb(255, 255, 255)')
 expect(bad).toEqual([])
})
