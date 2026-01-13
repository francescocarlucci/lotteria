const { expectRevert, time } = require('@openzeppelin/test-helpers');
const { expect } = require('chai');
const Lotteria = artifacts.require("Lotteria");

contract("Lotteria", (accounts) => {
    const [owner, user] = accounts;

    let lotteria;
    const maxWithdrawal = web3.utils.toWei("5", "ether"); // example maxWithdrawal
    const initialDeposit = web3.utils.toWei("10", "ether"); // initial big deposit

    beforeEach(async () => {
        // Deploy contract
        lotteria = await Lotteria.new(maxWithdrawal, { from: owner });

        // Send a big initial deposit so withdrawals have enough balance
        await web3.eth.sendTransaction({
            from: user,
            to: lotteria.address,
            value: initialDeposit
        });
    });

    it("should set the correct owner and maxWithdrawal", async () => {
        expect(await lotteria.owner()).to.equal(owner);
        expect((await lotteria.maxWithdrawal()).toString()).to.equal(maxWithdrawal);
    });

    it("should accept additional ETH deposits", async () => {
        const depositAmount = web3.utils.toWei("1", "ether");

        await web3.eth.sendTransaction({ from: user, to: lotteria.address, value: depositAmount });

        const balance = await web3.eth.getBalance(lotteria.address);
        expect(balance.toString()).to.equal(web3.utils.toBN(initialDeposit).add(web3.utils.toBN(depositAmount)).toString());
    });

    it("should not allow non-owner to withdraw", async () => {
        await expectRevert(
            lotteria.withdraw(web3.utils.toWei("1", "ether"), { from: user }),
            "Abort: caller is not the owner"
        );
    });

    it("should not allow withdrawal exceeding maxWithdrawal", async () => {
        await expectRevert(
            lotteria.withdraw(web3.utils.toWei("10", "ether"), { from: owner }),
            "Abort: maximum amount exceeded"
        );
    });

    it("should not allow withdrawal exceeding contract balance", async () => {
        const hugeAmount = web3.utils.toWei("100", "ether"); // way bigger than initial deposit
        await expectRevert(
            lotteria.withdraw(hugeAmount, { from: owner }),
            "Abort: insufficient balance"
        );
    });

    it("should allow withdrawal once per month", async () => {
        const withdrawAmount1 = web3.utils.toWei("3", "ether");
        const withdrawAmount2 = web3.utils.toWei("2", "ether");

        const initialOwnerBalance = web3.utils.toBN(await web3.eth.getBalance(owner));

        // First withdrawal
        const tx1 = await lotteria.withdraw(withdrawAmount1, { from: owner });
        const gasUsed1 = web3.utils.toBN(tx1.receipt.gasUsed);
        const txDetails1 = await web3.eth.getTransaction(tx1.tx);
        const gasCost1 = gasUsed1.mul(web3.utils.toBN(txDetails1.gasPrice));

        const finalOwnerBalance1 = web3.utils.toBN(await web3.eth.getBalance(owner));
        expect(finalOwnerBalance1.sub(initialOwnerBalance).add(gasCost1).toString()).to.equal(withdrawAmount1);

        // Attempt second withdrawal immediately → should fail
        await expectRevert(
            lotteria.withdraw(withdrawAmount2, { from: owner }),
            "Abort: only once per month is allowed"
        );

        // Move forward 31 days
        await time.increase(time.duration.days(31));

        // Second withdrawal now succeeds
        const tx2 = await lotteria.withdraw(withdrawAmount2, { from: owner });
        const finalContractBalance = await web3.eth.getBalance(lotteria.address);
        expect(finalContractBalance.toString()).to.equal(
            web3.utils.toBN(initialDeposit)
                .sub(web3.utils.toBN(withdrawAmount1))
                .sub(web3.utils.toBN(withdrawAmount2))
                .toString()
        );
    });

    it("should emit Withdraw event correctly", async () => {
        const withdrawAmount = web3.utils.toWei("4", "ether");

        const tx = await lotteria.withdraw(withdrawAmount, { from: owner });
        const logs = tx.logs;

        expect(logs.length).to.be.above(0);
        expect(logs[0].event).to.equal("Withdraw");
        expect(logs[0].args.to).to.equal(owner);
        expect(logs[0].args.amount.toString()).to.equal(withdrawAmount);
    });
});
