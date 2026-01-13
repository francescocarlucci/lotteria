// SPDX-License-Identifier: MIT
pragma solidity ^0.8.21;

contract Lotteria {
    address payable public immutable owner;
    uint256 public immutable maxWithdrawal;
    uint256 public lastWithdrawal;

    constructor(uint256 _maxWithdrawal) {
        owner = payable(msg.sender);
        maxWithdrawal = _maxWithdrawal;
        lastWithdrawal = 0;
    }

    modifier onlyOwner() {
        require(msg.sender == owner, "Abort: caller is not the owner");
        _;
    }

    modifier oncePerMonth() {
        require(block.timestamp >= lastWithdrawal + 30 days, "Abort: only once per month is allowed");
        _;
    }

    event Withdraw(address indexed to, uint256 amount);

    function withdraw(uint256 _amount) external onlyOwner oncePerMonth {
        require(_amount <= address(this).balance, "Abort: insufficient balance");
        require(_amount <= maxWithdrawal, "Abort: maximum amount exceeded");

        lastWithdrawal = block.timestamp; // this is a very basic Reentrancy protection, but good for the purpose

        (bool ok, ) = owner.call{value: _amount}("");
        require(ok, "Failed: ETH transfer failed");

        emit Withdraw(owner, _amount);
    }

    receive() external payable {}
}
