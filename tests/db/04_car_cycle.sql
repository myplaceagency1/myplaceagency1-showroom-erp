-- دورة العربية: الفحص والتجهيز والنقل والتسليم
create function pg_temp.fails(q text) returns boolean language plpgsql as $$ begin execute q; return false; exception when others then return true; end $$;
create function pg_temp.ok(b boolean, m text) returns void language plpgsql as $$ begin if b is not true then raise exception 'FAIL: %', m; end if; raise notice 'ok: %', m; end $$;
create function pg_temp.act(c text) returns void language sql as $$ select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000'||c,false) $$;
select set_config('request.jwt.claim.aal','aal1',false);
insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000c1','cy1@x'),('00000000-0000-0000-0000-0000000000c2','cy2@x'),('00000000-0000-0000-0000-0000000000c3','cy3@x');
create temp table w(tn uuid, b1 uuid, b2 uuid, cust uuid, car uuid, pu uuid, sale uuid, tr uuid); grant all on w to authenticated;
set role authenticated;
select pg_temp.act('c1'); select create_showroom('CYC');
insert into w(tn) select id from tenants where name='CYC';
insert into branches(tenant_id,name) select tn,'B2' from w;
update w set b2=(select id from branches where tenant_id=tn and name='B2'), b1=(select id from branches where tenant_id=tn and name<>'B2');
insert into parties(tenant_id,name) select tn,'C' from w; update w set cust=(select id from parties where tenant_id=tn);
with c as (insert into cars(tenant_id,branch_id,make,model,vin,ownership,condition) select tn,b1,'Kia','Rio','CYCVIN','owned','used' from w returning id) update w set car=(select id from c);
with p as (insert into car_purchases(tenant_id,car_id,seller_party_id,price) select tn,car,cust,100 from w returning id) update w set pu=(select id from p);
select post_purchase(pu) from w;
select add_member_by_email(tn,'cy3@x',(select id from roles where tenant_id=tn and key='sales')) from w;

insert into car_inspections(tenant_id,car_id,items) select tn,car,'{"engine":{"s":"good"}}' from w;
insert into car_prep_tasks(tenant_id,car_id,title,assignee) select tn,car,'دهان',auth.uid() from w;
select pg_temp.ok((select count(*)=1 from car_prep_tasks), 'prep task saved');
select pg_temp.ok(pg_temp.fails($q$insert into car_prep_tasks(tenant_id,car_id,title,assignee) select tn,car,'x','00000000-0000-0000-0000-0000000000c2' from w$q$), 'prep task needs a team member');
select pg_temp.ok(pg_temp.fails($q$update cars set branch_id=(select b2 from w) where id=(select car from w)$q$), 'branch cannot change without a transfer');
update w set tr=transfer_send(car,b2);
select pg_temp.ok((select c.branch_id=w.b1 from cars c, w where c.id=w.car), 'car stays in the first branch until received');
select pg_temp.ok(pg_temp.fails($q$select transfer_send(car,b2) from w$q$), 'one open transfer per car');
select pg_temp.ok(pg_temp.fails($q$update car_transfers set status='received'$q$), 'transfers change by function only');

select pg_temp.act('c3');
select pg_temp.ok(pg_temp.fails($q$select transfer_close(tr,true) from w$q$), 'sales employee cannot receive a transfer');
select pg_temp.ok(pg_temp.fails($q$insert into car_inspections(tenant_id,car_id,items) select tn,car,'{}' from w$q$), 'sales employee cannot inspect');
select pg_temp.act('c2'); select create_showroom('CYC2');
select pg_temp.ok((select count(*)=0 from car_inspections) and (select count(*)=0 from car_transfers) and (select count(*)=0 from car_prep_tasks), 'nothing leaks to another showroom');
select pg_temp.ok(pg_temp.fails($q$select transfer_close(tr,true) from w$q$), 'another showroom cannot receive');

select pg_temp.act('c1');
select transfer_close(tr,true) from w;
select pg_temp.ok((select c.branch_id=w.b2 from cars c, w where c.id=w.car), 'receiving moves the car');
select pg_temp.ok(pg_temp.fails($q$select transfer_close(tr,false) from w$q$), 'a closed transfer stays closed');
select pg_temp.ok(pg_temp.fails($q$update cars set branch_id=(select b1 from w) where id=(select car from w)$q$), 'guard is back after receiving');
with s as (insert into sales(tenant_id,branch_id,car_id,customer_party_id,sale_type,sale_price) select tn,b2,car,cust,'cash',200 from w returning id) update w set sale=(select id from s);
select pg_temp.ok(pg_temp.fails($q$insert into sale_deliveries(tenant_id,sale_id,receiver_name) select tn,sale,'C' from w$q$), 'no delivery before posting the sale');
select post_sale(sale) from w;
insert into sale_deliveries(tenant_id,sale_id,receiver_name) select tn,sale,'C' from w;
select pg_temp.ok((select count(*)=1 from sale_deliveries), 'delivery saved after posting');
select pg_temp.ok(pg_temp.fails($q$insert into sale_deliveries(tenant_id,sale_id,receiver_name) select tn,sale,'C' from w$q$), 'one delivery per sale');
select pg_temp.ok(pg_temp.fails($q$select transfer_send(car,b1) from w$q$), 'sold car cannot move');
